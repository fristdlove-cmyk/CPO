```javascript
(function () {
  var csrf = document.body.dataset.csrf;

  function post(url, body) {
    return fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-CSRF-Token": csrf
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
      burger.setAttribute("aria-expanded", open);
    });
  }

  // ==============================
  // CONFIRMATION DES FORMULAIRES
  // ==============================

  document.addEventListener("submit", function (e) {
    var msg = e.target.dataset && e.target.dataset.confirm;
    if (msg && !window.confirm(msg)) {
      e.preventDefault();
    }
  });

  // ==============================
  // LIKES ET SUPPRESSION COMMENTAIRES
  // ==============================

  document.addEventListener("click", function (e) {

    var like = e.target.closest(".like-btn");

    if (like) {
      post("/api/posts/" + like.dataset.id + "/like").then(function (d) {
        if (!d.ok_status) return alert(d.error || "Erreur");

        like.classList.toggle("liked", d.liked);
        like.querySelector(".like-count").textContent = d.count;
      });
    }

    var del = e.target.closest(".del-comment");

    if (del && window.confirm("Supprimer ce commentaire ?")) {
      post("/api/comments/" + del.dataset.id + "/delete").then(function (d) {
        if (!d.ok_status) return alert(d.error || "Erreur");

        del.closest(".comment").remove();

        document.querySelectorAll(".comment-count").forEach(function (n) {
          n.textContent = d.count;
        });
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

      err.textContent = "";

      post("/api/posts/" + form.dataset.id + "/comments", {
        content: ta.value
      }).then(function (d) {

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

        document.getElementById("comments").appendChild(box);

        ta.value = "";

        document.querySelectorAll(".comment-count").forEach(function (n) {
          n.textContent = d.count;
        });

      });
    });
  }

  // ==============================
  // DIAPORAMA BACKGROUND
  // ==============================

  var slides = document.querySelectorAll(".background-slider .slide");

  var images = [
    "static/Atelier-coupe-et-couture-e1759514836990.jpeg",
    "jjr_school/static/Labo-chimie2.jpeg",
    "templates/images (4).jpeg"
  ];

  if (slides.length > 0) {

    slides.forEach(function (slide, i) {
      if (images[i]) {
        slide.style.backgroundImage = "url('" + images[i] + "')";
      }
    });

    var index = 0;

    setInterval(function () {

      slides[index].classList.remove("active");

      index = (index + 1) % slides.length;

      slides[index].classList.add("active");

    }, 4000);
  }

  // ==============================
  // VÉRIFICATION INSCRIPTION
  // ==============================

  var reg = document.getElementById("register-form");

  if (reg) {
    reg.addEventListener("submit", function (e) {

      var p1 = document.getElementById("password").value;
      var p2 = document.getElementById("password2").value;

      if (p1 !== p2) {
        e.preventDefault();
        alert("Les mots de passe ne correspondent pas.");
      }

    });
  }

})();
```
