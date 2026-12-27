```javascript
(function () {
    "use strict";

    // =====================================
    // CONFIGURATION
    // =====================================

    var csrf = document.body.dataset.csrf || "";

    // =====================================
    // REQUÊTES POST
    // =====================================

    function post(url, body) {
        return fetch(url, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-CSRF-Token": csrf
            },
            body: JSON.stringify(body || {}),
            credentials: "same-origin"
        }).then(function (response) {
            return response.json().then(function (data) {
                data.ok_status = response.ok;
                return data;
            });
        });
    }

    // =====================================
    // MENU DE NAVIGATION
    // =====================================

    var burger = document.getElementById("burger");
    var menu = document.getElementById("menu");

    if (burger && menu) {
        burger.addEventListener("click", function () {
            var open = menu.classList.toggle("open");

            burger.setAttribute("aria-expanded", String(open));
        });

        menu.querySelectorAll("a").forEach(function (link) {
            link.addEventListener("click", function () {
                menu.classList.remove("open");
                burger.setAttribute("aria-expanded", "false");
            });
        });

        document.addEventListener("click", function (event) {
            if (
                !menu.contains(event.target) &&
                !burger.contains(event.target)
            ) {
                menu.classList.remove("open");
                burger.setAttribute("aria-expanded", "false");
            }
        });
    }

    // =====================================
    // CONFIRMATION DES FORMULAIRES
    // =====================================

    document.addEventListener("submit", function (event) {
        var message = event.target.dataset &&
                      event.target.dataset.confirm;

        if (message && !window.confirm(message)) {
            event.preventDefault();
        }
    });

    // =====================================
    // LIKES ET SUPPRESSION DES COMMENTAIRES
    // =====================================

    document.addEventListener("click", function (event) {
        var like = event.target.closest(".like-btn");

        if (like) {
            post("/api/posts/" + like.dataset.id + "/like")
                .then(function (data) {
                    if (!data.ok_status) {
                        alert(data.error || "Erreur");
                        return;
                    }

                    like.classList.toggle("liked", data.liked);

                    var count = like.querySelector(".like-count");

                    if (count) {
                        count.textContent = data.count;
                    }
                })
                .catch(function () {
                    alert("Erreur de connexion.");
                });
        }

        var del = event.target.closest(".del-comment");

        if (del && window.confirm("Supprimer ce commentaire ?")) {
            post("/api/comments/" + del.dataset.id + "/delete")
                .then(function (data) {
                    if (!data.ok_status) {
                        alert(data.error || "Erreur");
                        return;
                    }

                    var comment = del.closest(".comment");

                    if (comment) {
                        comment.remove();
                    }

                    document.querySelectorAll(".comment-count")
                        .forEach(function (element) {
                            element.textContent = data.count;
                        });
                })
                .catch(function () {
                    alert("Erreur de connexion.");
                });
        }
    });

    // =====================================
    // AJOUT DE COMMENTAIRES
    // =====================================

    var form = document.getElementById("comment-form");

    if (form) {
        form.addEventListener("submit", function (event) {
            event.preventDefault();

            var error = document.getElementById("comment-error");
            var textarea = form.querySelector("textarea");
            var comments = document.getElementById("comments");

            if (!textarea || !comments || !error) return;

            error.textContent = "";

            post("/api/posts/" + form.dataset.id + "/comments", {
                content: textarea.value
            })
            .then(function (data) {
                if (!data.ok_status) {
                    error.textContent = data.error || "Erreur";
                    return;
                }

                var box = document.createElement("div");
                box.className = "comment";

                var author = document.createElement("strong");
                author.textContent = data.author;

                var date = document.createElement("span");
                date.className = "muted";
                date.textContent = " " + data.created_at;

                var content = document.createElement("p");
                content.className = "content";
                content.textContent = data.content;

                var button = document.createElement("button");
                button.className = "btn btn-danger del-comment";
                button.type = "button";
                button.dataset.id = data.id;
                button.textContent = "Supprimer";

                box.append(author, date, content, button);
                comments.appendChild(box);

                textarea.value = "";

                document.querySelectorAll(".comment-count")
                    .forEach(function (element) {
                        element.textContent = data.count;
                    });
            })
            .catch(function () {
                error.textContent = "Erreur de connexion.";
            });
        });
    }

    // =====================================
    // DIAPORAMA DE LA PAGE D'ACCUEIL
    // =====================================

    var slides = document.querySelectorAll(
        ".background-slider .slide"
    );

    var images = window.imagesAccueil || [];

    if (slides.length && images.length) {
        var total = Math.min(slides.length, images.length);
        var index = 0;

        slides.forEach(function (slide, i) {
            if (i < total) {
                slide.style.backgroundImage =
                    'url("' + images[i] + '")';
            }

            slide.classList.toggle("active", i === 0);
        });

        var reducedMotion = window.matchMedia(
            "(prefers-reduced-motion: reduce)"
        ).matches;

        if (total > 1 && !reducedMotion) {
            window.setInterval(function () {
                slides[index].classList.remove("active");

                index = (index + 1) % total;

                slides[index].classList.add("active");
            }, 4000);
        }
    }

    // =====================================
    // VÉRIFICATION DE L'INSCRIPTION
    // =====================================

    var registerForm = document.getElementById("register-form");

    if (registerForm) {
        registerForm.addEventListener("submit", function (event) {
            var password = document.getElementById("password");
            var password2 = document.getElementById("password2");

            if (!password || !password2) return;

            if (password.value !== password2.value) {
                event.preventDefault();

                alert("Les mots de passe ne correspondent pas.");
            }
        });
    }

})();
```
