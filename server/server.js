
require("dotenv").config({
    path: require("path").resolve(__dirname, "../.env")
});

const express = require("express");
const path = require("path");
const pool = require("./db");
const fs = require("fs");
const multer = require("multer");
const bcrypt = require("bcryptjs");
const session = require("express-session");
const PgSession = require("connect-pg-simple")(session);

const app = express();
// Папка для фотографий мест
const uploadsDir = path.join(__dirname, "../public/uploads/places");

// Создаём папку, если её ещё нет
fs.mkdirSync(uploadsDir, { recursive: true });

// Настройки загрузки фотографий
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadsDir);
    },

    filename: (req, file, cb) => {
        const extensions = {
            "image/jpeg": ".jpg",
            "image/png": ".png",
            "image/webp": ".webp"
        };

        const extension = extensions[file.mimetype];

        cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${extension}`);
    }
});

const upload = multer({
    storage,

    limits: {
        fileSize: 5 * 1024 * 1024
    },

    fileFilter: (req, file, cb) => {
        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (!allowedTypes.includes(file.mimetype)) {
            return cb(new Error("Разрешены только JPG, PNG и WEBP"));
        }

        cb(null, true);
    }
});

app.use(express.json());


app.use(session({
    store: new PgSession({
        pool: pool,
        createTableIfMissing: true
    }),
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        secure: false,
        sameSite: "lax",
        maxAge: 7 * 24 * 60 * 60 * 1000
    }
}));


function startUserSession(req, user) {
    return new Promise((resolve, reject) => {
        req.session.regenerate(error => {
            if (error) return reject(error);

            req.session.userId = user.id;

            req.session.save(error => {
                if (error) return reject(error);
                resolve();
            });
        });
    });
}

// Проверка авторизации
async function requireAuth(req, res, next) {
    try {
        if (!req.session.userId) {
            return res.status(401).json({
                message: "Необходимо войти в аккаунт"
            });
        }

        const result = await pool.query(
            `SELECT id, display_name, email, avatar_url, role
             FROM users
             WHERE id = $1 AND is_active = TRUE`,
            [req.session.userId]
        );

        if (!result.rows.length) {
            return res.status(401).json({
                message: "Пользователь не найден"
            });
        }

        req.user = result.rows[0];
        next();

    } catch (error) {
        console.error("Ошибка проверки пользователя:", error);

        res.status(500).json({
            message: "Ошибка проверки авторизации"
        });
    }
}

// Проверка прав администратора
function requireAdmin(req, res, next) {
    requireAuth(req, res, () => {
        if (req.user.role !== "admin") {
            return res.status(403).json({
                message: "Недостаточно прав доступа"
            });
        }

        next();
    });
}

// ==================== СИСТЕМА ПОДДЕРЖКИ ====================

// Получение обращений текущего пользователя
app.get("/api/support/tickets", requireAuth, async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT id, subject, status, created_at, updated_at
             FROM support_tickets
             WHERE user_id = $1
             ORDER BY updated_at DESC`,
            [req.user.id]
        );

        res.json(result.rows);

    } catch (error) {
        console.error("Ошибка загрузки обращений:", error);
        res.status(500).json({
            message: "Не удалось загрузить обращения"
        });
    }
});


// Создание нового обращения
app.post("/api/support/tickets", requireAuth, async (req, res) => {
    const { subject, message } = req.body;

    if (!subject || !message ||
        !subject.trim() || !message.trim()) {
        return res.status(400).json({
            message: "Заполните тему и сообщение"
        });
    }

    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        const ticketResult = await client.query(
            `INSERT INTO support_tickets (user_id, subject, status)
VALUES ($1, $2, 'new')
             RETURNING id`,
            [req.user.id, subject.trim()]
        );

        const ticketId = ticketResult.rows[0].id;

        await client.query(
            `INSERT INTO support_messages (ticket_id, sender_id, message)
             VALUES ($1, $2, $3)`,
            [ticketId, req.user.id, message.trim()]
        );

        await client.query(
            `UPDATE support_tickets
             SET updated_at = CURRENT_TIMESTAMP
             WHERE id = $1`,
            [ticketId]
        );

        await client.query("COMMIT");

        res.status(201).json({
            success: true,
            ticketId: ticketId,
            message: "Обращение создано"
        });

    } catch (error) {
        await client.query("ROLLBACK");

        console.error("Ошибка создания обращения:", error);

        res.status(500).json({
            message: "Не удалось создать обращение"
        });

    } finally {
        client.release();
    }
});

// Получение сообщений конкретного обращения
app.get("/api/support/tickets/:id/messages", requireAuth, async (req, res) => {
    try {
        const ticketId = req.params.id;

        const ticketResult = await pool.query(
            `SELECT id, user_id, status
             FROM support_tickets
             WHERE id = $1`,
            [ticketId]
        );

        if (!ticketResult.rows.length) {
            return res.status(404).json({
                message: "Обращение не найдено"
            });
        }

        const ticket = ticketResult.rows[0];

        // Пользователь может смотреть только своё обращение
        if (req.user.role !== "admin" && ticket.user_id !== req.user.id) {
            return res.status(403).json({
                message: "Нет доступа к этому обращению"
            });
        }

        const messagesResult = await pool.query(
            `SELECT sm.id, sm.sender_id, sm.message, sm.created_at,
                    u.display_name, u.role
             FROM support_messages sm
             JOIN users u ON u.id = sm.sender_id
             WHERE sm.ticket_id = $1
             ORDER BY sm.created_at ASC`,
            [ticketId]
        );

        res.json(messagesResult.rows);

    } catch (error) {
        console.error("Ошибка загрузки сообщений:", error);

        res.status(500).json({
            message: "Не удалось загрузить сообщения"
        });
    }
});


// Отправка сообщения в существующее обращение
app.post("/api/support/tickets/:id/messages", requireAuth, async (req, res) => {
    const { message } = req.body;

    if (!message || !message.trim()) {
        return res.status(400).json({
            message: "Введите сообщение"
        });
    }

    try {
        const ticketResult = await pool.query(
            `SELECT id, user_id, status
             FROM support_tickets
             WHERE id = $1`,
            [req.params.id]
        );

        if (!ticketResult.rows.length) {
            return res.status(404).json({
                message: "Обращение не найдено"
            });
        }

        const ticket = ticketResult.rows[0];

        if (req.user.role !== "admin" && ticket.user_id !== req.user.id) {
            return res.status(403).json({
                message: "Нет доступа к этому обращению"
            });
        }

        if (ticket.status === "closed") {
            return res.status(400).json({
                message: "Это обращение закрыто"
            });
        }

        await pool.query(
            `INSERT INTO support_messages (ticket_id, sender_id, message)
             VALUES ($1, $2, $3)`,
            [ticket.id, req.user.id, message.trim()]
        );

        await pool.query(
            `UPDATE support_tickets
             SET updated_at = CURRENT_TIMESTAMP
             WHERE id = $1`,
            [ticket.id]
        );

        res.status(201).json({
            success: true,
            message: "Сообщение отправлено"
        });

    } catch (error) {
        console.error("Ошибка отправки сообщения:", error);

        res.status(500).json({
            message: "Не удалось отправить сообщение"
        });
    }
});

// Получение всех обращений для администратора
app.get("/api/admin/support/tickets", requireAdmin, async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT 
                t.id,
                t.user_id,
                t.subject,
                t.status,
                t.created_at,
                t.updated_at,
                u.display_name,
                u.email,
                (
                    SELECT sm.message
                    FROM support_messages sm
                    WHERE sm.ticket_id = t.id
                    ORDER BY sm.created_at DESC
                    LIMIT 1
                ) AS last_message
            FROM support_tickets t
            JOIN users u ON u.id = t.user_id
            ORDER BY t.updated_at DESC`
        );

        res.json(result.rows);

    } catch (error) {
        console.error("Ошибка загрузки обращений администратора:", error);

        res.status(500).json({
            message: "Не удалось загрузить обращения"
        });
    }
});
// Ответ администратора на обращение
app.post("/api/admin/support/tickets/:id/messages", requireAdmin, async (req, res) => {
    const { message } = req.body;
    const ticketId = req.params.id;

    if (!message || !message.trim()) {
        return res.status(400).json({
            message: "Введите сообщение"
        });
    }

    try {
        const ticketResult = await pool.query(
            `SELECT id, status
             FROM support_tickets
             WHERE id = $1`,
            [ticketId]
        );

        if (!ticketResult.rows.length) {
            return res.status(404).json({
                message: "Обращение не найдено"
            });
        }

        if (ticketResult.rows[0].status === "closed") {
            return res.status(400).json({
                message: "Обращение закрыто"
            });
        }

        await pool.query(
            `INSERT INTO support_messages (ticket_id, sender_id, message)
             VALUES ($1, $2, $3)`,
            [ticketId, req.user.id, message.trim()]
        );

        await pool.query(
            `UPDATE support_tickets
             SET updated_at = CURRENT_TIMESTAMP
             WHERE id = $1`,
            [ticketId]
        );

        res.status(201).json({
            success: true,
            message: "Ответ отправлен"
        });

    } catch (error) {
        console.error("Ошибка ответа администратора:", error);

        res.status(500).json({
            message: "Не удалось отправить ответ"
        });
    }
});

app.post("/api/auth/register", async (req, res) => {
    try {
        const { display_name, email, password } = req.body;

        if (
            typeof display_name !== "string" ||
            typeof email !== "string" ||
            typeof password !== "string"
        ) {
            return res.status(400).json({
                message: "Заполните все поля"
            });
        }

        const name = display_name.trim();
        const normalizedEmail = email.trim().toLowerCase();

        if (name.length < 2 || name.length > 100) {
            return res.status(400).json({
                message: "Имя должно содержать от 2 до 100 символов"
            });
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
            return res.status(400).json({
                message: "Введите корректный email"
            });
        }

        if (password.length < 8 || password.length > 72) {
            return res.status(400).json({
                message: "Пароль должен содержать от 8 до 72 символов"
            });
        }

        const passwordHash = await bcrypt.hash(password, 12);

        const result = await pool.query(
            `INSERT INTO users (display_name, email, password_hash)
             VALUES ($1, $2, $3)
             RETURNING id, display_name, email, avatar_url, role`,
            [name, normalizedEmail, passwordHash]
        );

        const user = result.rows[0];

        await startUserSession(req, user);

        res.status(201).json({
            message: "Регистрация прошла успешно",
            user
        });

    } catch (error) {
        if (error.code === "23505") {
            return res.status(409).json({
                message: "Этот email уже зарегистрирован"
            });
        }

        console.error("Ошибка регистрации:", error);

        res.status(500).json({
            message: "Не удалось зарегистрироваться"
        });
    }
});


app.post("/api/auth/login", async (req, res) => {
    try {
        const { email, password } = req.body;

        if (
            typeof email !== "string" ||
            typeof password !== "string"
        ) {
            return res.status(400).json({
                message: "Введите email и пароль"
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const result = await pool.query(
            `SELECT id, display_name, email, password_hash,
                    avatar_url, role, is_active
             FROM users
             WHERE LOWER(email) = $1`,
            [normalizedEmail]
        );

        if (!result.rows.length) {
            return res.status(401).json({
                message: "Неверный email или пароль"
            });
        }

        const user = result.rows[0];

        if (!user.is_active) {
            return res.status(403).json({
                message: "Аккаунт заблокирован"
            });
        }

        const passwordMatches = await bcrypt.compare(
            password,
            user.password_hash
        );

        if (!passwordMatches) {
            return res.status(401).json({
                message: "Неверный email или пароль"
            });
        }

        await startUserSession(req, user);

        delete user.password_hash;
        delete user.is_active;

        res.json({
            message: "Вход выполнен успешно",
            user
        });

    } catch (error) {
        console.error("Ошибка входа:", error);

        res.status(500).json({
            message: "Не удалось выполнить вход"
        });
    }
});


app.post("/api/auth/logout", (req, res) => {
    req.session.destroy(error => {
        if (error) {
            return res.status(500).json({
                message: "Не удалось выйти из аккаунта"
            });
        }

        res.clearCookie("connect.sid", {
            path: "/"
        });

        res.json({
            message: "Вы вышли из аккаунта"
        });
    });
});


app.get("/api/auth/me", requireAuth, (req, res) => {
    res.json({
        user: req.user
    });
});
// Получение исследованных мест пользователя

// Добавление и удаление места из избранного
app.post("/api/places/:id/favorite", requireAuth, async (req, res) => {
    try {
        const placeId = Number(req.params.id);

        if (!Number.isInteger(placeId) || placeId <= 0) {
            return res.status(400).json({
                message: "Некорректный ID места"
            });
        }

        const existing = await pool.query(
            `SELECT id
             FROM favorites
             WHERE user_id = $1 AND place_id = $2`,
            [req.user.id, placeId]
        );

        if (existing.rows.length > 0) {
            await pool.query(
                `DELETE FROM favorites
                 WHERE user_id = $1 AND place_id = $2`,
                [req.user.id, placeId]
            );

            return res.json({
                favorited: false,
                message: "Место удалено из избранного"
            });
        }

        await pool.query(
            `INSERT INTO favorites (user_id, place_id)
             VALUES ($1, $2)`,
            [req.user.id, placeId]
        );

        res.json({
            favorited: true,
            message: "Место добавлено в избранное"
        });

    } catch (error) {
        console.error("Ошибка избранного:", error);

        res.status(500).json({
            message: "Не удалось изменить избранное"
        });
    }
});

// Получение избранных мест пользователя
app.get("/api/user/favorites", requireAuth, async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT
                p.id,
                p.title,
                p.slug,
                p.cover_image,
                p.description
             FROM favorites f
             JOIN places p ON p.id = f.place_id
             WHERE f.user_id = $1
             ORDER BY f.id DESC`,
            [req.user.id]
        );

        res.json({ places: result.rows });
    } catch (error) {
        console.error("Ошибка получения избранного:", error);
        res.status(500).json({
            message: "Не удалось получить избранные места"
        });
    }
});

// Получение исследованных мест пользователя
app.get("/api/user/researched-places", requireAuth, async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT
                p.id,
                p.title,
                p.slug,
                p.cover_image,
                p.description,
                p.country_id,
                p.category_id,
                p.latitude,
                p.longitude,
                urp.researched_at
             FROM user_researched_places urp
             JOIN places p ON p.id = urp.place_id
             WHERE urp.user_id = $1
             ORDER BY urp.researched_at DESC`,
            [req.user.id]
        );

        res.json({
            places: result.rows
        });

    } catch (error) {
        console.error("Ошибка получения исследованных мест:", error);

        res.status(500).json({
            message: "Не удалось получить исследованные места"
        });
    }
});


// Проверка, исследовал ли пользователь место
app.get("/api/places/:id/researched", requireAuth, async (req, res) => {
    try {
        const placeId = Number(req.params.id);

        const result = await pool.query(
            `SELECT id
             FROM user_researched_places
             WHERE user_id = $1 AND place_id = $2`,
            [req.user.id, placeId]
        );

        res.json({
            researched: result.rows.length > 0
        });

    } catch (error) {
        console.error("Ошибка проверки исследования:", error);

        res.status(500).json({
            message: "Не удалось проверить исследование"
        });
    }
});

// Исследование места
app.post("/api/places/:id/research", requireAuth, async (req, res) => {
    try {
        const placeId = Number(req.params.id);

        if (!Number.isInteger(placeId) || placeId <= 0) {
            return res.status(400).json({
                message: "Некорректный ID места"
            });
        }

        const place = await pool.query(
            "SELECT id FROM places WHERE id = $1 AND status = 'published'",
            [placeId]
        );

        if (!place.rows.length) {
            return res.status(404).json({
                message: "Место не найдено"
            });
        }

        const result = await pool.query(
            `INSERT INTO user_researched_places (user_id, place_id)
             VALUES ($1, $2)
             ON CONFLICT (user_id, place_id) DO NOTHING
             RETURNING id`,
            [req.user.id, placeId]
        );

        res.json({
            success: true,
            researched: result.rows.length > 0,
            message: result.rows.length > 0
                ? "Место успешно исследовано"
                : "Это место уже исследовано"
        });

    } catch (error) {
        console.error("Ошибка исследования места:", error);

        res.status(500).json({
            message: "Не удалось сохранить исследование"
        });
    }
});

app.get("/api/admin/check", requireAdmin, (req, res) => {
    res.json({
        success: true,
        message: "Доступ администратора подтверждён"
    });
});

app.get("/api/admin/stats", requireAdmin, async (req, res) => {
    try {
        const [places, users, categories, countries] = await Promise.all([
            pool.query("SELECT COUNT(*) FROM places"),
            pool.query("SELECT COUNT(*) FROM users"),
            pool.query("SELECT COUNT(*) FROM categories"),
            pool.query("SELECT COUNT(*) FROM countries")
        ]);

        res.json({
            places: Number(places.rows[0].count),
            users: Number(users.rows[0].count),
            categories: Number(categories.rows[0].count),
            countries: Number(countries.rows[0].count)
        });

    } catch (error) {
        console.error("Ошибка загрузки статистики:", error);
        res.status(500).json({ error: "Ошибка загрузки статистики" });
    }
});

// Получение списка пользователей для админ-панели
app.get("/api/admin/users", requireAdmin, async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT
                id,
                display_name,
                email,
                role,
                is_active,
                created_at,
                avatar_url
            FROM users
            ORDER BY id DESC
        `);

        res.json(result.rows);

    } catch (error) {
        console.error("Ошибка загрузки пользователей:", error);

        res.status(500).json({
            message: "Не удалось загрузить пользователей"
        });
    }
});

// Блокировка и разблокировка пользователя
app.patch("/api/admin/users/:id/status", requireAdmin, async (req, res) => {
    try {
        const userId = Number(req.params.id);
        const { is_active } = req.body;

        if (!Number.isInteger(userId) || userId <= 0) {
            return res.status(400).json({
                message: "Некорректный ID пользователя"
            });
        }

        if (typeof is_active !== "boolean") {
            return res.status(400).json({
                message: "Некорректный статус"
            });
        }

        // Запрещаем блокировать собственный аккаунт
        if (userId === Number(req.user.id) && !is_active) {
            return res.status(403).json({
                message: "Нельзя заблокировать собственный аккаунт"
            });
        }

        const result = await pool.query(
            `UPDATE users
             SET is_active = $1
             WHERE id = $2 AND role != 'admin'
             RETURNING id, display_name, email, role, is_active`,
            [is_active, userId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: "Пользователь не найден или недоступен для изменения"
            });
        }

        res.json({
            message: is_active
                ? "Пользователь разблокирован"
                : "Пользователь заблокирован",
            user: result.rows[0]
        });

    } catch (error) {
        console.error("Ошибка изменения статуса пользователя:", error);

        res.status(500).json({
            message: "Не удалось изменить статус пользователя"
        });
    }
});

// Получение списка мест для админ-панели
app.get("/api/admin/places", requireAdmin, async (req, res) => {
    try {
       const result = await pool.query(`
    SELECT
        places.id,
        places.title,
        places.slug,
        places.country_id,
        places.category_id,
        places.description,
        places.history,
        places.founded_year,
        places.abandoned_year,
        places.latitude,
        places.longitude,
        places.cover_image,
        countries.name AS country,
        categories.name AS category
    FROM places
    LEFT JOIN countries ON places.country_id = countries.id
    LEFT JOIN categories ON places.category_id = categories.id
    ORDER BY places.id DESC
`);

        res.json(result.rows);

    } catch (error) {
        console.error("Ошибка загрузки мест:", error);
        res.status(500).json({
            error: "Не удалось загрузить места"
        });
    }
});

// Добавление нового места
app.post("/api/admin/places", requireAdmin, upload.single("placeImage"), async (req, res) => {    try {
        console.log("Данные нового места:", req.body);
        const {
    title,
    country_id,
    category_id,
    description,
    history,
    founded_year,
    abandoned_year,
    latitude,
    longitude
} = req.body;

// Путь к загруженной фотографии
const coverImage = req.file
    ? `/uploads/places/${req.file.filename}`
    : null;

        if (!title || !title.trim()) {
            return res.status(400).json({
                error: "Название места обязательно"
            });
        }

        const slug = title
            .trim()
            .toLowerCase()
            .replace(/[^a-zа-яё0-9]+/gi, "-")
            .replace(/^-|-$/g, "");

        const result = await pool.query(`
            INSERT INTO places (
                title,
                slug,
                country_id,
                category_id,
                description,
                history,
                founded_year,
                abandoned_year,
                latitude,
                longitude,
                cover_image
            )
            VALUES (
                $1, $2, $3, $4, $5, $6,
                $7, $8, $9, $10, $11
            )
            RETURNING *
        `, [
            title.trim(),
            slug,
            country_id || null,
            category_id || null,
            description || null,
            history || null,
            founded_year || null,
            abandoned_year || null,
            latitude || null,
            longitude || null,
            coverImage
        ]);

        res.status(201).json({
            success: true,
            place: result.rows[0]
        });

    } catch (error) {
        console.error("Ошибка добавления места:", error);

        res.status(500).json({
            error: "Не удалось добавить место"
        });
    }
});

// РЕДАКТИРОВАНИЕ МЕСТА
app.put("/api/admin/places/:id", requireAdmin, upload.single("placeImage"), async (req, res) => {
    try {
        const {
            title,
            country_id,
            category_id,
            description,
            history,
            founded_year,
            abandoned_year,
            latitude,
            longitude,
            cover_image
        } = req.body;

        if (!title || !title.trim()) {
            return res.status(400).json({
                error: "Название места обязательно"
            });
        }

        const slug = title
            .trim()
            .toLowerCase()
            .replace(/[^a-zа-яё0-9]+/gi, "-")
            .replace(/^-|-$/g, "");
            // Получаем старую фотографию места
const oldPlace = await pool.query(
    "SELECT cover_image FROM places WHERE id = $1",
    [req.params.id]
);

if (oldPlace.rows.length === 0) {
    return res.status(404).json({
        error: "Место не найдено"
    });
}

// Если выбрана новая фотография — используем её.
// Если нет — оставляем старую.
const coverImage = req.file
    ? `/uploads/places/${req.file.filename}`
    : oldPlace.rows[0].cover_image;

        const result = await pool.query(`
            UPDATE places
            SET
                title = $1,
                slug = $2,
                country_id = $3,
                category_id = $4,
                description = $5,
                history = $6,
                founded_year = $7,
                abandoned_year = $8,
                latitude = $9,
                longitude = $10,
                cover_image = $11
            WHERE id = $12
            RETURNING *
        `, [
            title.trim(),
            slug,
            country_id || null,
            category_id || null,
            description || null,
            history || null,
            founded_year || null,
            abandoned_year || null,
            latitude || null,
            longitude || null,
coverImage,
req.params.id
        ]);

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: "Место не найдено"
            });
        }

        res.json({
            success: true,
            place: result.rows[0]
        });

    } catch (error) {
        console.error("Ошибка редактирования места:", error);
        res.status(500).json({  
            error: "Не удалось изменить место"
        });
    }
});

app.delete("/api/admin/places/:id", requireAdmin, async (req, res) => {
    try {
        const placeId = Number(req.params.id);

        if (!Number.isInteger(placeId) || placeId <= 0) {
            return res.status(400).json({
                message: "Некорректный ID места"
            });
        }

        const result = await pool.query(
            "DELETE FROM places WHERE id = $1 RETURNING id",
            [placeId]
        );

        if (result.rowCount === 0) {
            return res.status(404).json({
                message: "Место не найдено"
            });
        }

        res.json({
            message: "Место успешно удалено",
            id: result.rows[0].id
        });

    } catch (error) {
        console.error("Ошибка удаления места:", error);

        res.status(500).json({
            message: "Ошибка при удалении места"
        });
    }
});

// Получение стран и категорий для формы
app.get("/api/admin/directories", requireAdmin, async (req, res) => {


    try {
        const [countries, categories] = await Promise.all([
            pool.query(`
                SELECT id, name
                FROM countries
                ORDER BY name
            `),
            pool.query(`
                SELECT id, name
                FROM categories
                ORDER BY name
            `)
        ]);

        res.json({
            countries: countries.rows,
            categories: categories.rows
        });

    } catch (error) {
        console.error("Ошибка загрузки справочников:", error);

        res.status(500).json({
            error: "Не удалось загрузить страны и категории"
        });
    }
});
// Добавление новой категории
app.post("/api/admin/categories", requireAdmin, async (req, res) => {
    try {
        const { name } = req.body;

        if (typeof name !== "string" || !name.trim()) {
            return res.status(400).json({
                message: "Введите название категории"
            });
        }

        const categoryName = name.trim();

        const slug = categoryName
            .toLowerCase()
            .replace(/[^a-zа-яё0-9]+/gi, "-")
            .replace(/^-|-$/g, "");

        const result = await pool.query(
            `INSERT INTO categories (name, slug)
             VALUES ($1, $2)
             RETURNING id, name, slug`,
            [categoryName, slug]
        );

        res.status(201).json({
            message: "Категория добавлена",
            category: result.rows[0]
        });

    } catch (error) {
        console.error("Ошибка добавления категории:", error);

        res.status(500).json({
            message: "Не удалось добавить категорию"
        });
    }
});
// Добавление новой страны
app.post("/api/admin/countries", requireAdmin, async (req, res) => {
    try {
        const { name } = req.body;

        if (typeof name !== "string" || !name.trim()) {
            return res.status(400).json({
                message: "Введите название страны"
            });
        }

        const countryName = name.trim();

        const result = await pool.query(
            `INSERT INTO countries (name)
             VALUES ($1)
             RETURNING id, name`,
            [countryName]
        );

        res.status(201).json({
            message: "Страна добавлена",
            country: result.rows[0]
        });

    } catch (error) {
        console.error("Ошибка добавления страны:", error);

        res.status(500).json({
            message: "Не удалось добавить страну"
        });
    }
});
// Редактирование категории
app.put("/api/admin/categories/:id", requireAdmin, async (req, res) => {
    try {
        const categoryId = Number(req.params.id);
        const { name } = req.body;

        if (!Number.isInteger(categoryId) || categoryId <= 0) {
            return res.status(400).json({
                message: "Некорректный ID категории"
            });
        }

        if (typeof name !== "string" || !name.trim()) {
            return res.status(400).json({
                message: "Введите название категории"
            });
        }

        const categoryName = name.trim();

        const slug = categoryName
            .toLowerCase()
            .replace(/[^a-zа-яё0-9]+/gi, "-")
            .replace(/^-|-$/g, "");

        const result = await pool.query(
            `UPDATE categories
             SET name = $1, slug = $2
             WHERE id = $3
             RETURNING id, name, slug`,
            [categoryName, slug, categoryId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: "Категория не найдена"
            });
        }

        res.json({
            message: "Категория обновлена",
            category: result.rows[0]
        });

    } catch (error) {
        console.error("Ошибка редактирования категории:", error);

        res.status(500).json({
            message: "Не удалось изменить категорию"
        });
    }
});
// Редактирование страны
app.put("/api/admin/countries/:id", requireAdmin, async (req, res) => {
    try {
        const countryId = Number(req.params.id);
        const { name } = req.body;

        if (!Number.isInteger(countryId) || countryId <= 0) {
            return res.status(400).json({
                message: "Некорректный ID страны"
            });
        }

        if (typeof name !== "string" || !name.trim()) {
            return res.status(400).json({
                message: "Введите название страны"
            });
        }

        const result = await pool.query(
            `UPDATE countries
             SET name = $1
             WHERE id = $2
             RETURNING id, name`,
            [name.trim(), countryId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: "Страна не найдена"
            });
        }

        res.json({
            message: "Страна обновлена",
            country: result.rows[0]
        });

    } catch (error) {
        console.error("Ошибка редактирования страны:", error);

        res.status(500).json({
            message: "Не удалось изменить страну"
        });
    }
});
// Удаление категории
app.delete("/api/admin/categories/:id", requireAdmin, async (req, res) => {
    try {
        const categoryId = Number(req.params.id);

        if (!Number.isInteger(categoryId) || categoryId <= 0) {
            return res.status(400).json({
                message: "Некорректный ID категории"
            });
        }

        // Проверяем, используется ли категория в местах
        const places = await pool.query(
            "SELECT id FROM places WHERE category_id = $1 LIMIT 1",
            [categoryId]
        );

        if (places.rows.length > 0) {
            return res.status(409).json({
                message: "Нельзя удалить категорию: она используется в местах"
            });
        }

        const result = await pool.query(
            "DELETE FROM categories WHERE id = $1 RETURNING id",
            [categoryId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: "Категория не найдена"
            });
        }

        res.json({
            message: "Категория удалена",
            id: result.rows[0].id
        });

    } catch (error) {
        console.error("Ошибка удаления категории:", error);

        res.status(500).json({
            message: "Не удалось удалить категорию"
        });
    }
});
// Удаление страны
app.delete("/api/admin/countries/:id", requireAdmin, async (req, res) => {
    try {
        const countryId = Number(req.params.id);

        if (!Number.isInteger(countryId) || countryId <= 0) {
            return res.status(400).json({
                message: "Некорректный ID страны"
            });
        }

        // Проверяем, используется ли страна в местах
        const places = await pool.query(
            "SELECT id FROM places WHERE country_id = $1 LIMIT 1",
            [countryId]
        );

        if (places.rows.length > 0) {
            return res.status(409).json({
                message: "Нельзя удалить страну: она используется в местах"
            });
        }

        const result = await pool.query(
            "DELETE FROM countries WHERE id = $1 RETURNING id",
            [countryId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: "Страна не найдена"
            });
        }

        res.json({
            message: "Страна удалена",
            id: result.rows[0].id
        });

    } catch (error) {
        console.error("Ошибка удаления страны:", error);

        res.status(500).json({
            message: "Не удалось удалить страну"
        });
    }
});
// Отдаём HTML, CSS и JS
app.use(express.static(path.join(__dirname, "../public")));


app.get("/api/test", async (req, res) => {
    try {
        const result = await pool.query("SELECT NOW()");

        console.log("PostgreSQL подключён!");

        res.json({
            success: true,
            message: "Подключение успешно",
            time: result.rows[0].now
        });

    } catch (error) {
        console.error("ОШИБКА POSTGRESQL:");
        console.error(error);

        res.status(500).json({
            success: false,
            message: error.message,
            code: error.code
        });
    }
});

// Получение всех опубликованных мест для архива
app.get("/api/places", async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT
                p.id,
                p.title,
                p.slug,
                p.description,
                p.founded_year,
                p.abandoned_year,
                p.cover_image,
                c.name AS country,
                cat.name AS category,
                cat.slug AS category_slug
            FROM places p
            LEFT JOIN countries c ON p.country_id = c.id
            LEFT JOIN categories cat ON p.category_id = cat.id
            WHERE p.status = 'published'
            ORDER BY p.id
        `);

        res.json(result.rows);

    } catch (error) {
        console.error(error.message);

        res.status(500).json({
            message: "Не удалось получить список мест"
        });
    }
});

app.get("/api/filters", async (req, res) => {
    try {
        const countries = await pool.query(`
            SELECT DISTINCT c.id, c.name
            FROM countries c
            JOIN places p ON p.country_id = c.id
            WHERE p.status = 'published'
            ORDER BY c.name
        `);

        const categories = await pool.query(`
            SELECT DISTINCT cat.id, cat.name, cat.slug
            FROM categories cat
            JOIN places p ON p.category_id = cat.id
            WHERE p.status = 'published'
            ORDER BY cat.name
        `);

        res.json({
            countries: countries.rows,
            categories: categories.rows
        });

    } catch (error) {
        console.error("Ошибка загрузки фильтров:", error);

        res.status(500).json({
            message: "Не удалось загрузить фильтры"
        });
    }
});


// Получение одного места по ID
app.get("/api/places/:id", async (req, res) => {
    try {
        const id = Number(req.params.id);

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                message: "Некорректный ID объекта"
            });
        }

        const result = await pool.query(`
            SELECT
                p.id,
                p.title,
                p.slug,
                p.description,
                p.history,
                p.founded_year,
                p.abandoned_year,
                p.latitude,
                p.longitude,
                p.cover_image,
                c.name AS country,
                cat.name AS category,

                -- Фотографии
                COALESCE((
                    SELECT json_agg(
                        json_build_object(
                            'id', ph.id,
                            'image_url', ph.image_url,
                            'caption', ph.caption
                        )
                        ORDER BY ph.sort_order
                    )
                    FROM place_photos ph
                    WHERE ph.place_id = p.id
                ), '[]'::json) AS photos,

                -- Интересные факты
                COALESCE((
                    SELECT json_agg(
                        json_build_object(
                            'id', f.id,
                            'fact_text', f.fact_text
                        )
                        ORDER BY f.id
                    )
                    FROM place_facts f
                    WHERE f.place_id = p.id
                ), '[]'::json) AS facts,

                -- Хронология
                COALESCE((
                    SELECT json_agg(
                        json_build_object(
                            'year', t.year,
                            'title', t.title,
                            'description', t.description
                        )
                        ORDER BY t.sort_order
                    )
                    FROM place_timeline t
                    WHERE t.place_id = p.id
                ), '[]'::json) AS timeline,

                -- Сравнения фотографий
                COALESCE((
                    SELECT json_agg(
                        json_build_object(
                            'id', pc.id,
                            'old_image', pc.old_image,
                            'new_image', pc.new_image,
                            'old_year', pc.old_year,
                            'new_year', pc.new_year,
                            'description', pc.description
                        )
                        ORDER BY pc.sort_order, pc.id
                    )
                    FROM place_comparisons pc
                    WHERE pc.place_id = p.id
                ), '[]'::json) AS comparisons

            FROM places p
            LEFT JOIN countries c ON p.country_id = c.id
            LEFT JOIN categories cat ON p.category_id = cat.id
            WHERE p.id = $1 AND p.status = 'published'
        `, [id]);

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: "Объект не найден"
            });
        }

        res.json(result.rows[0]);

    } catch (error) {
        console.error("Ошибка получения объекта:", error);

        res.status(500).json({
            message: "Не удалось получить информацию об объекте"
        });
    }
});


const PORT = process.env.PORT || 3000;

// ======================================
// ЖУРНАЛ НАБЛЮДЕНИЙ
// ======================================

// Получение заметок конкретного места
app.get("/api/places/:id/notes", async (req, res) => {
    try {
        const placeId = Number(req.params.id);

        if (!Number.isInteger(placeId) || placeId <= 0) {
            return res.status(400).json({
                message: "Некорректный ID места"
            });
        }

        const result = await pool.query(
    `SELECT
        place_notes.id,
        place_notes.note,
        place_notes.created_at,
        users.display_name AS username
     FROM place_notes
     JOIN users ON users.id = place_notes.user_id
     WHERE place_notes.place_id = $1
     ORDER BY place_notes.created_at DESC`,
    [placeId]
);

        res.json({ notes: result.rows });

    } catch (error) {
        console.error("Ошибка загрузки заметок:", error);

        res.status(500).json({
            message: "Не удалось загрузить заметки"
        });
    }
});


// Добавление заметки к месту
app.post("/api/places/:id/notes", requireAuth, async (req, res) => {
    try {
        const placeId = Number(req.params.id);
        const note = String(req.body.note || "").trim();

        if (!Number.isInteger(placeId) || placeId <= 0) {
            return res.status(400).json({
                message: "Некорректный ID места"
            });
        }

        if (!note || note.length < 3) {
            return res.status(400).json({
                message: "Заметка слишком короткая"
            });
        }

        if (note.length > 2000) {
            return res.status(400).json({
                message: "Заметка не должна превышать 2000 символов"
            });
        }

        const result = await pool.query(
            `INSERT INTO place_notes (user_id, place_id, note)
             VALUES ($1, $2, $3)
             RETURNING id, note, created_at`,
            [req.user.id, placeId, note]
        );

        res.status(201).json({
            message: "Наблюдение сохранено",
            note: result.rows[0]
        });

    } catch (error) {
        console.error("Ошибка сохранения заметки:", error);

        res.status(500).json({
            message: "Не удалось сохранить наблюдение"
        });
    }
});

app.listen(PORT, () => {
    console.log(`Сервер запущен: http://localhost:${PORT}`);
});
