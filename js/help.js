document.addEventListener("DOMContentLoaded", async () => {

    const ticketsList = document.getElementById("ticketsList");
    const chatEmpty = document.getElementById("chatEmpty");
    const chatContent = document.getElementById("chatContent");
    const messagesContainer = document.getElementById("messagesContainer");

    const chatTicketTitle = document.getElementById("chatTicketTitle");
    const chatTicketStatus = document.getElementById("chatTicketStatus");

    const messageForm = document.getElementById("messageForm");
    const messageInput = document.getElementById("messageInput");

    const newTicketBtn = document.getElementById("newTicketBtn");
    const newTicketModal = document.getElementById("newTicketModal");
    const closeTicketModal = document.getElementById("closeTicketModal");
    const newTicketForm = document.getElementById("newTicketForm");

    let tickets = [];
    let activeTicketId = null;


    // Экранирование текста
    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        }[char]));
    }


    // Форматирование даты
    function formatDate(date) {
        return new Date(date).toLocaleString("ru-RU", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit"
        });
    }


    // Загрузка обращений
    async function loadTickets() {
        try {
            const response = await fetch("/api/support/tickets");

            if (response.status === 401) {
                window.location.href = "login.html";
                return;
            }

            if (!response.ok) {
                throw new Error("Ошибка загрузки обращений");
            }

            tickets = await response.json();

            renderTickets();

        } catch (error) {
            console.error(error);

            ticketsList.innerHTML = `
                <div class="tickets-empty">
                    Не удалось загрузить обращения.
                </div>
            `;
        }
    }


    // Отображение списка
    function renderTickets() {

        if (!tickets.length) {
            ticketsList.innerHTML = `
                <div class="tickets-empty">
                    У вас пока нет обращений.<br>
                    Создайте первое.
                </div>
            `;
            return;
        }

        ticketsList.innerHTML = tickets.map(ticket => `
            <div class="ticket-item ${activeTicketId == ticket.id ? "active" : ""}"
                 data-id="${ticket.id}">

                <h3>${escapeHTML(ticket.subject)}</h3>

                <div class="ticket-item-meta">
                    <span>${formatDate(ticket.created_at)}</span>

                    <span>
                        ${ticket.status === "closed" ? "Закрыто" : "Открыто"}
                    </span>
                </div>

            </div>
        `).join("");

        ticketsList.querySelectorAll(".ticket-item").forEach(item => {
            item.addEventListener("click", () => {
                openTicket(item.dataset.id);
            });
        });
    }


    // Открытие обращения
    async function openTicket(ticketId) {

        activeTicketId = ticketId;

        renderTickets();

        const ticket = tickets.find(t => t.id == ticketId);

        if (!ticket) return;

        chatEmpty.classList.add("hidden");
        chatContent.classList.remove("hidden");

        chatTicketTitle.textContent = ticket.subject;

        const isClosed = ticket.status === "closed";

        chatTicketStatus.textContent = isClosed ? "Закрыто" : "Открыто";
        chatTicketStatus.classList.toggle("closed", isClosed);

        messageInput.disabled = isClosed;
        messageForm.querySelector("button").disabled = isClosed;

        messageInput.placeholder = isClosed
            ? "Обращение закрыто"
            : "Напишите сообщение...";

        messagesContainer.innerHTML = `
            <div class="messages-empty">
                Загрузка сообщений...
            </div>
        `;

        try {
            const response = await fetch(
                `/api/support/tickets/${ticketId}/messages`
            );

            if (!response.ok) {
                throw new Error("Ошибка загрузки сообщений");
            }

            const messages = await response.json();

            renderMessages(messages);

        } catch (error) {
            console.error(error);

            messagesContainer.innerHTML = `
                <div class="messages-empty">
                    Не удалось загрузить сообщения.
                </div>
            `;
        }
    }


    // Отображение сообщений
    function renderMessages(messages) {

        if (!messages.length) {
            messagesContainer.innerHTML = `
                <div class="messages-empty">
                    Сообщений пока нет.
                </div>
            `;
            return;
        }

        messagesContainer.innerHTML = messages.map(message => {

            const ownMessage = message.sender_id == getCurrentUserId();

            return `
                <div class="message ${ownMessage ? "own" : ""}">

                    <div class="message-author">
                        ${escapeHTML(message.display_name)}
                    </div>

                    <div class="message-text">
                        ${escapeHTML(message.message)}
                    </div>

                    <div class="message-date">
                        ${formatDate(message.created_at)}
                    </div>

                </div>
            `;
        }).join("");

        messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }


    // ID текущего пользователя
    // Получим его через API профиля
    let currentUserId = null;

    function getCurrentUserId() {
        return currentUserId;
    }

    async function loadCurrentUser() {
        try {
            const response = await fetch("/api/auth/me");

            if (!response.ok) return;

            const data = await response.json();

            currentUserId = data.user?.id ?? data.id ?? null;

        } catch (error) {
            console.error("Ошибка загрузки пользователя:", error);
        }
    }


    // Создание обращения
    newTicketBtn.addEventListener("click", () => {
        newTicketModal.classList.remove("hidden");
    });

    closeTicketModal.addEventListener("click", () => {
        newTicketModal.classList.add("hidden");
    });

    newTicketModal.addEventListener("click", event => {
        if (event.target === newTicketModal) {
            newTicketModal.classList.add("hidden");
        }
    });


    newTicketForm.addEventListener("submit", async event => {
        event.preventDefault();

        const subject = document.getElementById("ticketSubject").value.trim();
        const message = document.getElementById("ticketMessage").value.trim();

        if (!subject || !message) return;

        const button = newTicketForm.querySelector("button");
        button.disabled = true;
        button.textContent = "СОЗДАНИЕ...";

        try {
            const response = await fetch("/api/support/tickets", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    subject,
                    message
                })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || "Ошибка создания обращения");
            }

            newTicketForm.reset();
            newTicketModal.classList.add("hidden");

            await loadTickets();

            if (data.ticketId) {
                await openTicket(data.ticketId);
            }

        } catch (error) {
            alert(error.message);
        } finally {
            button.disabled = false;
            button.textContent = "СОЗДАТЬ ОБРАЩЕНИЕ";
        }
    });


    // Отправка сообщения
    messageForm.addEventListener("submit", async event => {
        event.preventDefault();

        if (!activeTicketId) return;

        const message = messageInput.value.trim();

        if (!message) return;

        const button = messageForm.querySelector("button");
        button.disabled = true;

        try {
            const response = await fetch(
                `/api/support/tickets/${activeTicketId}/messages`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({ message })
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || "Ошибка отправки");
            }

            messageInput.value = "";

            await openTicket(activeTicketId);

        } catch (error) {
            alert(error.message);
        } finally {
            button.disabled = false;
        }
    });


    // Запуск
    await loadCurrentUser();
    await loadTickets();

});