const pageMessage = document.getElementById("pageMessage");
    const cabinetContent = document.getElementById("cabinetContent");

    async function loadProfile() {
        try {
            const response = await fetch("/api/auth/me");

            if (response.status === 401) {
                window.location.href = "login.html";
                return;
            }

            if (!response.ok) {
                throw new Error("Не удалось загрузить профиль");
            }

            const data = await response.json();
            const user = data.user;

            document.getElementById("userName").textContent =
                user.display_name;

            document.getElementById("userEmail").textContent =
                user.email;

            document.getElementById("userAvatar").textContent =
                user.display_name.charAt(0).toUpperCase();

                        pageMessage.style.display = "none";
            cabinetContent.hidden = false;

            await loadResearchedPlaces();
            await loadFavoritePlaces();

        } catch (error) {
            pageMessage.textContent = error.message;
        }
    }

    async function loadResearchedPlaces() {
    const container = document.getElementById("researchedPlacesList");

    try {
        const response = await fetch("/api/user/researched-places");

        if (!response.ok) {
            throw new Error("Не удалось загрузить исследованные места");
        }

        const data = await response.json();
        const places = data.places;

        if (!places.length) {
            container.innerHTML = `
                <p class="empty-text">
                    Ты пока не исследовал ни одного места.
                    Отправляйся на карту и начни своё исследование.
                </p>
            `;
            return;
        }

        container.innerHTML = places.map(place => {
            const image = place.cover_image
                ? place.cover_image
                : "img/default-place.jpg";

            const date = new Date(place.researched_at)
                .toLocaleDateString("ru-RU");

            return `
                <a href="place.html?id=${place.id}"
                   class="researched-place-card">

                    <div class="researched-place-image">
                        <img src="${image}"
                             alt="${place.title}"
                             loading="lazy">
                    </div>

                    <div class="researched-place-info">
                        <h3>${place.title}</h3>

                        <p>
                            ${place.description || "Описание отсутствует."}
                        </p>

                        <p class="researched-place-date">
                            ИССЛЕДОВАНО: ${date}
                        </p>
                    </div>

                </a>
            `;
        }).join("");

    } catch (error) {
        console.error("Ошибка загрузки исследованных мест:", error);

        container.innerHTML = `
            <p class="empty-text">
                Не удалось загрузить исследованные места.
            </p>
        `;
    }
}

// Загрузка избранных мест
async function loadFavoritePlaces() {
    const container = document.getElementById("favoritePlacesList");

    try {
        const response = await fetch("/api/user/favorites");

        if (!response.ok) {
            throw new Error("Не удалось загрузить избранное");
        }

        const data = await response.json();
        const places = data.places;

        if (!places || places.length === 0) {
            container.innerHTML = `
                <p class="empty-text">
                    У тебя пока нет избранных мест.
                    Добавляй интересные объекты в избранное.
                </p>
            `;
            return;
        }

        container.innerHTML = places.map(place => {
            const image = place.cover_image
                ? place.cover_image
                : "img/default-place.jpg";

            return `
                <a href="place.html?id=${place.id}"
                   class="researched-place-card">

                    <div class="researched-place-image">
                        <img src="${image}"
                             alt="${place.title}"
                             loading="lazy">
                    </div>

                    <div class="researched-place-info">
                        <h3>${place.title}</h3>

                        <p>
                            ${place.description || "Описание отсутствует."}
                        </p>
                    </div>

                </a>
            `;
        }).join("");

    } catch (error) {
        console.error("Ошибка загрузки избранного:", error);

        container.innerHTML = `
            <p class="empty-text">
                Не удалось загрузить избранные места.
            </p>
        `;
    }
}

    document.getElementById("logoutButton").addEventListener("click", async () => {
        try {
            const response = await fetch("/api/auth/logout", {
                method: "POST"
            });

            if (!response.ok) {
                throw new Error("Не удалось выйти из аккаунта");
            }

            window.location.href = "login.html";

        } catch (error) {
            alert(error.message);
        }
    });

    loadProfile();