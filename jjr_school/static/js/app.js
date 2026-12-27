```javascript
(function () {
    "use strict";

    // =========================================
    // CONFIGURATION
    // =========================================

    var csrf = document.body.dataset.csrf || "";

    // =========================================
    // REQUÊTES POST
    // =========================================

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

    // =========================================
    // HEADER ET NAVIGATION
    // =========================================

    var header = document.getElementById("header");
    var burger = document.getElementById("burger");
    var nav = document.getElementById("nav");

    if (header) {
        var onScroll = function () {
            header.classList.toggle("is-scrolled", window.scrollY > 10);
        };

        window.addEventListener("scroll", onScroll, { passive: true });
        onScroll();
    }

    function setMenu(open) {
        if (!nav || !burger) return;

        nav.classList.toggle("is-open", open);
        burger.setAttribute("aria-expanded", String(open));
        burger.setAttribute(
            "aria-label",
            open ? "Fermer le menu" : "Ouvrir le menu"
        );
    }

    if (burger && nav) {
        burger.addEventListener("click", function () {
            setMenu(!nav.classList.contains("is-open"));
        });

        nav.querySelectorAll("a").forEach(function (link) {
            link.addEventListener("click", function () {
                setMenu(false);
            });
        });

        document.addEventListener("click", function (event) {
            if (
                nav.classList.contains("is-open") &&
                !nav.contains(event.target) &&
                !burger.contains(event.target)
            ) {
                setMenu(false);
            }
        });

        window.addEventListener("keydown", function (event) {
            if (event.key === "Escape") {
                setMenu(false);
            }
        });
    }

    // =========================================
    // LIENS ACTIFS DE NAVIGATION
    // =========================================

    if ("IntersectionObserver" in window && nav) {
        var sectionLinks = [];

        nav.querySelectorAll('a[href^="#"]:not(.btn)').forEach(function (link) {
            var target = document.querySelector(link.getAttribute("href"));

            if (target) {
                sectionLinks.push({
                    link: link,
                    section: target
                });
            }
        });

        if (sectionLinks.length) {
            var sectionObserver = new IntersectionObserver(function (entries) {
                entries.forEach(function (entry) {
                    if (!entry.isIntersecting) return;

                    sectionLinks.forEach(function (item) {
                        item.link.classList.toggle(
                            "is-active",
                            item.section === entry.target
                        );
                    });
                });
            }, {
                rootMargin: "-45% 0px -50% 0px"
            });

            sectionLinks.forEach(function (item) {
                sectionObserver.observe(item.section);
            });
        }
    }

    // =========================================
    // CONFIRMATION DES FORMULAIRES
    // =========================================

    document.addEventListener("submit", function (event) {
        var message = event.target.dataset &&
                      event.target.dataset.confirm;

        if (message && !window.confirm(message)) {
            event.preventDefault();
        }
    });

    // =========================================
    // ONGLETS
    // =========================================

    var tabs = Array.from(document.querySelectorAll('[role="tab"]'));

    function selectTab(selectedTab) {
        tabs.forEach(function (tab) {
            var active = tab === selectedTab;
            var panelId = tab.getAttribute("aria-controls");
            var panel = panelId ? document.getElementById(panelId) : null;

            tab.setAttribute("aria-selected", String(active));
            tab.tabIndex = active ? 0 : -1;

            if (panel) {
                panel.hidden = !active;
            }
        });
    }

    tabs.forEach(function (tab, index) {
        tab.addEventListener("click", function () {
            selectTab(tab);
        });

        tab.addEventListener("keydown", function (event) {
            var next = null;

            if (event.key === "ArrowRight") {
                next = tabs[(index + 1) % tabs.length];
            }

            if (event.key === "ArrowLeft") {
                next = tabs[(index - 1 + tabs.length) % tabs.length];
            }

            if (next) {
                event.preventDefault();
                selectTab(next);
                next.focus();
            }
        });
    });

    // =========================================
    // COMPTEURS ANIMÉS
    // =========================================

    var numbers = Array.from(document.querySelectorAll("[data-count]"));

    function formatNumber(number) {
        return number.toLocaleString("fr-FR").replace(/\u202f|\u00a0/g, " ");
    }

    function runCounters() {
        var start = performance.now();
        var duration = 1400;

        numbers.forEach(function (element) {
            element.textContent = "0";
        });

        function tick() {
            var progress = Math.min(
                (performance.now() - start) / duration,
                1
            );

            var eased = 1 - Math.pow(1 - progress, 3);

            numbers.forEach(function (element) {
                var target = Number(element.dataset.count) || 0;
                var suffix = element.dataset.suffix || "";

                element.textContent =
                    formatNumber(Math.round(target * eased)) + suffix;
            });

            if (progress < 1) {
                window.setTimeout(tick, 16);
            }
        }

        tick();
    }

    var stats = document.querySelector(".stats");

    if (
        stats &&
        numbers.length &&
        "IntersectionObserver" in window &&
        !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
        var counterObserver = new IntersectionObserver(function (entries) {
            if (entries[0].isIntersecting) {
                runCounters();
                counterObserver.disconnect();
            }
        }, {
            threshold: 0.3
        });

        counterObserver.observe(stats);
    }

    // =========================================
    // ANIMATIONS D'APPARITION
    // =========================================

    var revealElements = document.querySelectorAll(
        ".section__head, .split__text, .split__media, " +
        ".panel, .mosaic, .services, .news, .contact, " +
        ".opts, .cal, .tt, .comms"
    );

    if (
        "IntersectionObserver" in window &&
        !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
        var revealObserver = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (entry.isIntersecting) {
                    entry.target.classList.add("is-in");
                    revealObserver.unobserve(entry.target);
                }
            });
        }, {
            threshold: 0.08
        });

        revealElements.forEach(function (element) {
            element.classList.add("reveal");
            revealObserver.observe(element);
        });
    } else {
        revealElements.forEach(function (element) {
            element.classList.add("is-in");
        });
    }

    // =========================================
    // DIAPORAMA DE LA PAGE D'ACCUEIL
    // =========================================

    var slides = document.querySelectorAll(
        ".background-slider .slide"
    );

    var images = window.imagesAccueil || [];

    if (slides.length && images.length) {
        var totalSlides = Math.min(slides.length, images.length);
        var slideIndex = 0;

        slides.forEach(function (slide, index) {
            if (index < totalSlides) {
                slide.style.backgroundImage =
                    'url("' + images[index] + '")';
            }

            slide.classList.toggle("active", index === 0);
        });

        var reducedMotion = window.matchMedia(
            "(prefers-reduced-motion: reduce)"
        ).matches;

        if (totalSlides > 1 && !reducedMotion) {
            window.setInterval(function () {
                slides[slideIndex].classList.remove("active");

                slideIndex = (slideIndex + 1) % totalSlides;

                slides[slideIndex].classList.add("active");
            }, 4000);
        }
    }

    // =========================================
    // LIKES ET SUPPRESSION DES COMMENTAIRES
    // =========================================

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

    // =========================================
    // AJOUT DE COMMENTAIRES
    // =========================================

    var commentForm = document.getElementById("comment-form");

    if (comment
