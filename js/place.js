
const params = new URLSearchParams(window.location.search);
const placeId = params.get("id");

const content = document.getElementById("placeContent");

// Экранирование текста для безопасного вывода в HTML
const escapeHTML = (value = "") => {
    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
};

// Проверка адреса изображения
function safeImage(url) {
    if (!url) return "";

    const value = String(url).trim();

    if (
        /^[a-z][a-z0-9+.-]*:/i.test(value) &&
        !/^https?:\/\//i.test(value)
    ) {
        return "";
    }

    return escapeHTML(value);
}

// Сообщение, если данных нет
function emptyMessage(text) {
    return `
        <div class="empty-state">
            ${escapeHTML(text)}
        </div>
    `;
}

// Информационная панель справа в первом экране
function renderInfoPanel(place) {
    return `
        <aside class="place-info-panel">

            <div class="info-panel-item">
                <span class="info-panel-label">СТРАНА</span>
                <span class="info-panel-value">
                    ${escapeHTML(place.country || "Не указана")}
                </span>
            </div>

            <div class="info-panel-item">
                <span class="info-panel-label">КАТЕГОРИЯ</span>
                <span class="info-panel-value">
                    ${escapeHTML(place.category || "Не указана")}
                </span>
            </div>

            <div class="info-panel-item">
                <span class="info-panel-label">ГОД ОСНОВАНИЯ</span>
                <span class="info-panel-value">
                    ${escapeHTML(place.founded_year ?? "—")}
                </span>
            </div>

            <div class="info-panel-item">
                <span class="info-panel-label">ГОД ЗАБРОШЕННОСТИ</span>
                <span class="info-panel-value">
                    ${escapeHTML(place.abandoned_year ?? "—")}
                </span>
            </div>

            <div class="info-panel-status">
                <span class="status-dot"></span>
                ИСТОРИЧЕСКИЙ ОБЪЕКТ
            </div>

        </aside>
    `;
}


// Сравнение старых и новых фотографий
function renderComparisons(comparisons = []) {
    if (!comparisons.length) {
        return emptyMessage("Сравнения фотографий пока не добавлены.");
    }

    const cards = comparisons.map((item, index) => {
        const oldImage = safeImage(item.old_image);
        const newImage = safeImage(item.new_image);

        if (!oldImage || !newImage) return "";

        return `
            <article class="comparison-card">
                <div class="comparison-slider" data-comparison="${index}">
                    <span class="comparison-tag old">
                        ТОГДА · ${escapeHTML(item.old_year ?? "ГОД НЕ УКАЗАН")}
                    </span>

                    <span class="comparison-tag new">
                        СЕЙЧАС · ${escapeHTML(item.new_year ?? "ГОД НЕ УКАЗАН")}
                    </span>

                    <img src="${oldImage}" alt="Исторический вид объекта" loading="lazy">

                    <img
                        class="comparison-new"
                        src="${newImage}"
                        alt="Современный вид объекта"
                        loading="lazy"
                    >

                    <div
                        class="comparison-divider"
                        role="slider"
                        tabindex="0"
                        aria-label="Переместить границу сравнения"
                        aria-valuemin="0"
                        aria-valuemax="100"
                        aria-valuenow="50"
                    ></div>
                </div>

                <div class="comparison-info">
                    <div class="comparison-years">
                        ${escapeHTML(item.old_year ?? "—")}
                        <span>—</span>
                        ${escapeHTML(item.new_year ?? "—")}
                    </div>
                    <h3>Изменения во времени</h3>
                    <p>${escapeHTML(item.description || "Описание пока не добавлено.")}</p>
                </div>
            </article>
        `;
    }).join("");

    return cards
        ? `<div class="comparison-grid">${cards}</div>`
        : emptyMessage("Не удалось загрузить фотографии для сравнения.");
}


// Фотогалерея
function renderPhotos(photos = []) {
    if (!photos.length) {
        return emptyMessage("Фотографии пока не добавлены.");
    }

    return `
        <div class="photo-grid">

            ${photos.map((photo, index) => {
                const image = safeImage(photo.image_url);

                if (!image) return "";

                return `
                    <button
                        class="photo-item"
                        type="button"
                        data-image="${image}"
                        data-caption="${escapeHTML(photo.caption || "")}"
                    >

                        <img
                            src="${image}"
                            alt="${escapeHTML(
                                photo.caption || "Фотография объекта"
                            )}"
                            loading="lazy"
                        >

                        <span class="photo-number">
                            ${String(index + 1).padStart(2, "0")}
                        </span>

                        <span class="photo-caption">
                            ${escapeHTML(
                                photo.caption || "Фотография объекта"
                            )}
                        </span>

                    </button>
                `;
            }).join("")}

        </div>
    `;
}

// Интересные факты
function renderFacts(facts = []) {
    if (!facts.length) {
        return emptyMessage("Интересные факты пока не добавлены.");
    }

    return `
        <div class="facts-grid">

            ${facts.map((fact, index) => `
                <article class="fact-card">

                    <span class="fact-number">
                        ${String(index + 1).padStart(2, "0")}
                    </span>

                    <p>
                        ${escapeHTML(fact.fact_text || "")}
                    </p>

                </article>
            `).join("")}

        </div>
    `;
}

// Горизонтальная хронология
function renderTimeline(events = []) {
    if (!events.length) {
        return emptyMessage("Исторические события пока не добавлены.");
    }

    return `
        <div class="timeline-track">

            ${events.map((event, index) => `
                <article class="timeline-item">

                    <div class="timeline-top">
                        <span class="timeline-index">
                            ${String(index + 1).padStart(2, "0")}
                        </span>

                        <span class="timeline-dot"></span>
                    </div>

                    <div class="timeline-year">
                        ${escapeHTML(event.year ?? "—")}
                    </div>

                    <h3>
                        ${escapeHTML(event.title || "")}
                    </h3>

                    <p>
                        ${escapeHTML(event.description || "")}
                    </p>

                </article>
            `).join("")}

        </div>
    `;
}

// Расположение объекта
function renderMap(place) {
    if (place.latitude == null || place.longitude == null) {
        return emptyMessage("Координаты объекта пока не добавлены.");
    }

    const lat = Number(place.latitude);
    const lng = Number(place.longitude);

    if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        Math.abs(lat) > 90 ||
        Math.abs(lng) > 180
    ) {
        return emptyMessage("Координаты объекта указаны некорректно.");
    }

    const mapUrl =
        `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=13/${lat}/${lng}`;

    return `
        <div class="place-map-content">

            <div class="map-coordinate">
                <span>ШИРОТА</span>
                <strong>${lat}</strong>
            </div>

            <div class="map-coordinate">
                <span>ДОЛГОТА</span>
                <strong>${lng}</strong>
            </div>

            <a
                href="${mapUrl}"
                target="_blank"
                rel="noopener noreferrer"
                class="map-link"
            >
                ОТКРЫТЬ НА КАРТЕ ↗
            </a>

        </div>
    `;
}

// Основная страница объекта
function renderPlace(place) {
    const photos = Array.isArray(place.photos) ? place.photos : [];
    const facts = Array.isArray(place.facts) ? place.facts : [];
    const timeline = Array.isArray(place.timeline) ? place.timeline : [];
    const comparisons = Array.isArray(place.comparisons)
        ? place.comparisons
        : [];

    const title = escapeHTML(place.title || "Без названия");
    const cover = safeImage(place.cover_image);

    document.title = `${place.title || "Объект"} — LOST PLACES`;

    content.innerHTML = `

        <!-- ПЕРВЫЙ ЭКРАН -->

        <section class="place-hero">

            ${cover ? `
                <img
                    class="place-hero-image"
                    src="${cover}"
                    alt="${title}"
                    fetchpriority="high"
                >
            ` : ""}

            <div class="place-hero-overlay"></div>

            <div class="place-hero-top">
                <span class="hero-project-name">
                    LOST<span>.</span>PLACES
                </span>

                <span class="hero-project-label">
                    АРХИВ ЗАБЫТЫХ МЕСТ
                </span>
            </div>

            <div class="place-hero-content">

                <div class="hero-label">
                    ИСТОРИЧЕСКИЙ АРХИВ
                    <span></span>
                    ${escapeHTML(place.country || "")}
                </div>

                <h1 class="hero-title">
                    ${title}
                </h1>

                <p class="hero-description">
                    ${escapeHTML(
                        place.description ||
                        "История этого места ещё не добавлена."
                    )}
                </p>

               <a href="#about" class="hero-scroll">
    ИЗУЧИТЬ ИСТОРИЮ
    <span>↓</span>
</a>

<button class="research-place-btn" id="researchPlaceButton" type="button">
    <span>+</span> ИССЛЕДОВАТЬ МЕСТО
</button>

            </div>

            ${renderInfoPanel(place)}

            <div class="hero-bottom-line">
                <span>01 — ИССЛЕДОВАНИЕ ОБЪЕКТА</span>
                <span>LOST PLACES © 2026</span>
            </div>

        </section>


        <!-- ИСТОРИЯ -->

        <section class="place-section history-section" id="about">

            <div class="section-side">
                <span class="section-number">01</span>
                <span class="section-side-label">ИСТОРИЯ</span>
            </div>

            <div class="section-main">

                <div class="section-label">
                    ЗНАКОМСТВО С ОБЪЕКТОМ
                </div>

                <h2 class="section-heading">
                    История<br>
                    этого места<span>.</span>
                </h2>

                <div class="history-content">
                    ${escapeHTML(
                        place.history ||
                        "История объекта пока не добавлена."
                    )}
                </div>

            </div>

        </section>


        <!-- СРАВНЕНИЕ -->

        <section class="place-section comparison-section" id="comparison">

            <div class="section-side">
                <span class="section-number">02</span>
                <span class="section-side-label">ИЗМЕНЕНИЯ</span>
            </div>

            <div class="section-main">

                <div class="section-label">
                    ВРЕМЯ НЕ ОСТАНАВЛИВАЕТСЯ
                </div>

                <h2 class="section-heading">
                    Тогда и<br>
                    сейчас<span>.</span>
                </h2>

                <p class="section-intro">
                    Сравните исторический облик места
                    с его современным состоянием.
                    Перемещайте ползунок, чтобы увидеть изменения.
                </p>

                ${renderComparisons(comparisons)}

            </div>

        </section>


        <!-- ХРОНОЛОГИЯ -->

        <section class="place-section timeline-section" id="timeline">

            <div class="section-side">
                <span class="section-number">03</span>
                <span class="section-side-label">ХРОНОЛОГИЯ</span>
            </div>

            <div class="section-main">

                <div class="section-label">
                    ПУТЬ ЧЕРЕЗ ГОДЫ
                </div>

                <h2 class="section-heading">
                    Следы<br>
                    времени<span>.</span>
                </h2>

                ${renderTimeline(timeline)}

            </div>

        </section>


        <!-- ФОТОГАЛЕРЕЯ -->

        <section class="place-section gallery-section" id="gallery">

            <div class="section-side">
                <span class="section-number">04</span>
                <span class="section-side-label">ФОТОАРХИВ</span>
            </div>

            <div class="section-main">

                <div class="section-label">
                    ВИЗУАЛЬНАЯ ИСТОРИЯ
                </div>

                <h2 class="section-heading">
                    Взгляд<br>
                    в прошлое<span>.</span>
                </h2>

                <p class="section-intro">
                    Фотографии, которые помогают
                    сохранить историю этого места.
                </p>

                ${renderPhotos(photos)}

            </div>

        </section>


        <!-- ФАКТЫ -->

        <section class="place-section facts-section" id="facts">

            <div class="section-side">
                <span class="section-number">05</span>
                <span class="section-side-label">ФАКТЫ</span>
            </div>

            <div class="section-main">

                <div class="section-label">
                    ЧТО СТОИТ ЗНАТЬ
                </div>

                <h2 class="section-heading">
                    За пределами<br>
                    истории<span>.</span>
                </h2>

                ${renderFacts(facts)}

            </div>

        </section>


        <!-- КАРТА -->

        <section class="place-section location-section" id="location">

            <div class="section-side">
                <span class="section-number">06</span>
                <span class="section-side-label">ГЕОГРАФИЯ</span>
            </div>

            <div class="section-main">

                <div class="section-label">
                    МЕСТО НА КАРТЕ
                </div>

                <h2 class="section-heading">
                    Где находится<br>
                    объект<span>.</span>
                </h2>

                ${renderMap(place)}

            </div>

        </section>


               </section>


        <!-- ЖУРНАЛ НАБЛЮДЕНИЙ -->

        <section class="place-section notes-section" id="notes">

            <div class="section-side">
                <span class="section-number">07</span>
                <span class="section-side-label">ЖУРНАЛ</span>
            </div>

            <div class="section-main">

                <div class="section-label">
                    ЗАПИСИ ИССЛЕДОВАТЕЛЕЙ
                </div>

                <h2 class="section-heading">
                    Голоса<br>
                    исследователей<span>.</span>
                </h2>

                <p class="section-intro">
                    Каждое забытое место хранит свои истории.
                    Оставьте здесь собственное наблюдение.
                </p>

                <form class="notes-form" id="notesForm">

                    <label class="notes-form-label" for="noteInput">
                        НОВАЯ ЗАПИСЬ
                    </label>

                    <textarea
                        class="notes-textarea"
                        id="noteInput"
                        maxlength="2000"
                        placeholder="Опишите свои наблюдения..."
                        required
                    ></textarea>

                    <div class="notes-form-bottom">

                        <span class="notes-counter" id="notesCounter">
                            0 / 2000
                        </span>

                        <button class="notes-submit" type="submit">
                            ОСТАВИТЬ ЗАПИСЬ ↗
                        </button>

                    </div>

                </form>

                <div class="notes-list" id="notesList">
                    <div class="empty-state">
                        Загрузка записей...
                    </div>
                </div>

            </div>

        </section>


        <!-- ЗАВЕРШЕНИЕ -->

        <section class="place-ending">

            <span class="ending-label">
                LOST.PLACES — АРХИВ ИСТОРИЙ
            </span>

            <h2>
                У каждого<br>
                места есть<br>
                <span>своя история.</span>
            </h2>

            <a href="archive.html" class="ending-link">
                ВЕРНУТЬСЯ В АРХИВ ↗
            </a>

        </section>

    `;

        initComparisonSliders();
    initGallery();
    initRevealAnimations();
    initResearchButton();
    initNotes();

}



// Перемещение разделителя сравнений мышью и пальцем
function initComparisonSliders() {
    document.querySelectorAll("[data-comparison]").forEach(slider => {
        const handle = slider.querySelector(".comparison-divider");
        if (!handle) return;

        let isDragging = false;

        const updatePosition = (clientX) => {
            const rect = slider.getBoundingClientRect();
            let position = ((clientX - rect.left) / rect.width) * 100;
            position = Math.max(0, Math.min(100, position));

            slider.style.setProperty("--split", `${position}%`);
            handle.setAttribute("aria-valuenow", Math.round(position));
        };

        handle.addEventListener("pointerdown", event => {
            isDragging = true;
            handle.setPointerCapture(event.pointerId);
            updatePosition(event.clientX);
        });

        handle.addEventListener("pointermove", event => {
            if (!isDragging) return;
            updatePosition(event.clientX);
        });

        handle.addEventListener("pointerup", () => {
            isDragging = false;
        });

        handle.addEventListener("pointercancel", () => {
            isDragging = false;
        });

        handle.addEventListener("keydown", event => {
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
            event.preventDefault();

            const current = parseFloat(
                slider.style.getPropertyValue("--split")
            ) || 50;

            const change = event.key === "ArrowRight" ? 2 : -2;
            const position = Math.max(0, Math.min(100, current + change));

            slider.style.setProperty("--split", `${position}%`);
            handle.setAttribute("aria-valuenow", position);
        });
    });
}



// Открытие фотографий на весь экран
function initGallery() {
    const lightbox = document.getElementById("placeLightbox");
    const lightboxImage = document.getElementById("lightboxImage");
    const closeButton = document.getElementById("lightboxClose");

    if (!lightbox || !lightboxImage || !closeButton) return;

    document.querySelectorAll(".photo-item").forEach(button => {
        button.addEventListener("click", () => {
            lightboxImage.src = button.dataset.image;
            lightboxImage.alt =
                button.dataset.caption || "Фотография объекта";

            lightbox.classList.add("open");
            document.body.classList.add("lightbox-active");
        });
    });

    function closeLightbox() {
        lightbox.classList.remove("open");
        lightboxImage.src = "";
        document.body.classList.remove("lightbox-active");
    }

    closeButton.addEventListener("click", closeLightbox);

    lightbox.addEventListener("click", event => {
        if (event.target === lightbox) {
            closeLightbox();
        }
    });

    document.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            closeLightbox();
        }
    });
}

// Появление блоков при прокрутке
function initRevealAnimations() {
    const sections = document.querySelectorAll(".place-section");

    if (!("IntersectionObserver" in window)) {
        sections.forEach(section => {
            section.classList.add("is-visible");
        });
        return;
    }

    const observer = new IntersectionObserver(entries => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add("is-visible");
                observer.unobserve(entry.target);
            }
        });
    }, {
        threshold: 0.12
    });

    sections.forEach(section => {
        observer.observe(section);
    });
}
// Сохранение исследованного места
// Сохранение и проверка исследованного места
// Сохранение и проверка исследованного места
async function initResearchButton() {
    const button = document.getElementById("researchPlaceButton");

    if (!button) return;

    // Проверяем, исследовано ли место ранее
    try {
        const checkResponse = await fetch(
            `/api/places/${encodeURIComponent(placeId)}/researched`
        );

        if (checkResponse.ok) {
            const checkData = await checkResponse.json();

            if (checkData.researched) {
                button.innerHTML = "✓ МЕСТО ИССЛЕДОВАНО";
                button.disabled = true;
                return;
            }
        }
    } catch (error) {
        console.error("Ошибка проверки исследования:", error);
    }

    // Обработчик нажатия
    button.addEventListener("click", async () => {
        button.disabled = true;

        try {
            const response = await fetch(
                `/api/places/${encodeURIComponent(placeId)}/research`,
                {
                    method: "POST"
                }
            );

            const data = await response.json();

            if (response.status === 401) {
                alert("Войдите в аккаунт, чтобы исследовать места.");
                button.disabled = false;
                return;
            }

            if (!response.ok) {
                alert(data.message || "Не удалось сохранить исследование.");
                button.disabled = false;
                return;
            }

            button.innerHTML = "✓ МЕСТО ИССЛЕДОВАНО";

        } catch (error) {
            console.error("Ошибка исследования:", error);
            alert("Не удалось связаться с сервером.");
            button.disabled = false;
        }
    });
}

// ======================================
// ЖУРНАЛ НАБЛЮДЕНИЙ
// ======================================

function initNotes() {
    const form = document.getElementById("notesForm");
    const textarea = document.getElementById("noteInput");
    const counter = document.getElementById("notesCounter");
    const list = document.getElementById("notesList");

    if (!form || !textarea || !counter || !list) return;

    const submitButton = form.querySelector(".notes-submit");

    // Счётчик символов
    textarea.addEventListener("input", () => {
        counter.textContent = `${textarea.value.length} / 2000`;
    });

    // Загрузка заметок
    async function loadNotes() {
        try {
            const response = await fetch(
                `/api/places/${encodeURIComponent(placeId)}/notes`
            );

            if (!response.ok) {
                throw new Error("Не удалось загрузить заметки");
            }

            const data = await response.json();
            const notes = Array.isArray(data.notes) ? data.notes : [];

            if (!notes.length) {
                list.innerHTML = emptyMessage(
                    "Пока никто не оставил наблюдений. Станьте первым исследователем."
                );
                return;
            }

            list.innerHTML = notes.map(note => {
                const date = new Date(note.created_at);

                const formattedDate = Number.isNaN(date.getTime())
                    ? "Дата не указана"
                    : date.toLocaleString("ru-RU", {
                        dateStyle: "long",
                        timeStyle: "short"
                    });

                return `
                    <article class="note-card">

                        <div class="note-card-header">

                            <span class="note-author">
                                ${escapeHTML(note.username || "Исследователь")}
                            </span>

                            <span class="note-date">
                                ${escapeHTML(formattedDate)}
                            </span>

                        </div>

                        <p class="note-text">
                            ${escapeHTML(note.note || "")}
                        </p>

                    </article>
                `;
            }).join("");

        } catch (error) {
            console.error("Ошибка загрузки журнала:", error);

            list.innerHTML = emptyMessage(
                "Не удалось загрузить записи."
            );
        }
    }

    // Публикация заметки
    form.addEventListener("submit", async event => {
        event.preventDefault();

        const note = textarea.value.trim();

        if (note.length < 3) {
            alert("Заметка должна содержать минимум 3 символа.");
            return;
        }

        if (note.length > 2000) {
            alert("Максимальная длина заметки — 2000 символов.");
            return;
        }

        submitButton.disabled = true;
        submitButton.textContent = "СОХРАНЕНИЕ...";

        try {
            const response = await fetch(
                `/api/places/${encodeURIComponent(placeId)}/notes`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({ note })
                }
            );

            const data = await response.json();

            if (response.status === 401) {
                alert("Войдите в аккаунт, чтобы оставить наблюдение.");
                return;
            }

            if (!response.ok) {
                alert(data.message || "Не удалось сохранить заметку.");
                return;
            }

            textarea.value = "";
            counter.textContent = "0 / 2000";

            await loadNotes();

        } catch (error) {
            console.error("Ошибка публикации заметки:", error);
            alert("Не удалось связаться с сервером.");
        } finally {
            submitButton.disabled = false;
            submitButton.textContent = "ОСТАВИТЬ ЗАПИСЬ ↗";
        }
    });

    // Загружаем записи при открытии страницы
    loadNotes();
}

// Загрузка объекта из PostgreSQL через API
async function loadPlace() {
    if (!content) {
        console.error("Не найден элемент #placeContent");
        return;
    }

    if (!placeId || !/^[1-9]\d*$/.test(placeId)) {
        content.innerHTML = emptyMessage(
            "Некорректный адрес объекта."
        );
        return;
    }

    try {
        const response = await fetch(
            `/api/places/${encodeURIComponent(placeId)}`
        );

        if (response.status === 404) {
            content.innerHTML = emptyMessage(
                "Такого объекта не существует."
            );
            return;
        }

        if (!response.ok) {
            throw new Error(`Ошибка сервера: ${response.status}`);
        }

        const place = await response.json();

        renderPlace(place);

    } catch (error) {
        console.error("Ошибка загрузки объекта:", error);

        content.innerHTML = emptyMessage(
            "Не удалось загрузить информацию. Проверьте подключение к серверу."
        );
    }
}

loadPlace();
