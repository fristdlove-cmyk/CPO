(function () {

    "use strict";

    var csrf = document.body.dataset.csrf;

    // ==============================
    // REQUÊTES POST
    // ==============================

    function post(url, body) {

        return fetch(url, {

            method: "POST",

            headers: {
                "Content-Type": "application/json",
                "X-CSRF-Token": csrf || ""
            },

            body: JSON.stringify(body || {}),

            credentials: "same-origin"

        }).then(function (r) {

            return r.json().then(function (d) {

                d.ok_status = r.ok;

                return d;

            });

        });

    }

    // ==============================
    // MENU BURGER
    // ==============================

    var burger = document.getElementById("burger");
    var menu = document.getElementById("menu");

    if (burger && menu) {

        burger.addEventListener("click", function () {

            var open = menu.classList.toggle("open");

            burger.setAttribute("aria-expanded", String(open));

        });

    }

    // ==============================
    // CONFIRMATION FORMULAIRES
    // ==============================

    document.addEventListener("submit", function (e) {

        var msg = e.target.dataset && e.target.dataset.confirm;

        if (msg && !window.confirm(msg)) {

            e.preventDefault();

        }

    });

    // ==============================
    // LIKES ET SUPPRESSION
    // ==============================

    document.addEventListener("click", function (e) {

        var like = e.target.closest(".like-btn");

        if (like) {

            post("/api/posts/" + like.dataset.id + "/like")

                .then(function (d) {

                    if (!d.ok_status) {

                        alert(d.error || "Erreur");

                        return;

                    }

                    like.classList.toggle("liked", d.liked);

                    var count = like.querySelector(".like-count");

                    if (count) {
                        count.textContent = d.count;
                    }

                })

                .catch(function () {

                    alert("Erreur de connexion.");

                });

        }

        var del = e.target.closest(".del-comment");

        if (del && window.confirm("Supprimer ce commentaire ?")) {

            post("/api/comments/" + del.dataset.id + "/delete")

                .then(function (d) {

                    if (!d.ok_status) {

                        alert(d.error || "Erreur");

                        return;

                    }

                    var comment = del.closest(".comment");

                    if (comment) {
                        comment.remove();
                    }

                    document.querySelectorAll(".comment-count").forEach(function (n) {

                        n.textContent = d.count;

                    });

                })

                .catch(function () {

                    alert("Erreur de connexion.");

                });

        }

    });

    // ==============================
    // AJOUT DE COMMENTAIRES
    // ==============================

    var form = document.getElementById("comment-form");

    if (form) {

        form.addEventListener("submit", function (e) {

            e.preventDefault();

            var err = document.getElementById("comment-error");

            var ta = form.querySelector("textarea");

            var comments = document.getElementById("comments");

            if (!ta || !comments || !err) return;

            err.textContent = "";

            post("/api/posts/" + form.dataset.id + "/comments", {

                content: ta.value

            })

            .then(function (d) {

                if (!d.ok_status) {

                    err.textContent = d.error || "Erreur";

                    return;

                }

                var box = document.createElement("div");

                box.className = "comment";

                var s = document.createElement("strong");

                s.textContent = d.author;

                var t = document.createElement("span");

                t.className = "muted";

                t.textContent = " " + d.created_at;

                var p = document.createElement("p");

                p.className = "content";

                p.textContent = d.content;

                var b = document.createElement("button");

                b.className = "btn btn-danger del-comment";

                b.type = "button";

                b.dataset.id = d.id;

                b.textContent = "Supprimer";

                box.append(s, t, p, b);

                comments.appendChild(box);

                ta.value = "";

                document.querySelectorAll(".comment-count").forEach(function (n) {

                    n.textContent = d.count;

                });

            })

            .catch(function () {

                err.textContent = "Erreur de connexion.";

            });

        });

    }

 /* =================================
   DIAPORAMA DE LA PAGE D'ACCUEIL
================================= */

(function () {

    var slides = document.querySelectorAll(
        ".background-slider .slide"
    );

    var images = window.imagesAccueil || [];

    if (slides.length === 0 || images.length === 0) {
        console.error("Diaporama : images ou éléments HTML introuvables.");
        return;
    }

    var nombreImages = Math.min(slides.length, images.length);

    var index = 0;

    slides.forEach(function (slide, i) {

        if (i < nombreImages) {

            slide.style.backgroundImage =
                'url("' + images[i] + '")';

        }

        slide.classList.toggle("active", i === 0);

    });

    if (nombreImages > 1) {

        setInterval(function () {

            slides[index].classList.remove("active");

            index = (index + 1) % nombreImages;

            slides[index].classList.add("active");

        }, 4000);

    }

})();
    // ==============================
    // VÉRIFICATION INSCRIPTION
    // ==============================

    var reg = document.getElementById("register-form");

    if (reg) {

        reg.addEventListener("submit", function (e) {

            var p1 = document.getElementById("password");

            var p2 = document.getElementById("password2");

            if (!p1 || !p2) return;

            if (p1.value !== p2.value) {

                e.preventDefault();

                alert("Les mots de passe ne correspondent pas.");

            }

        });

    }

})();
