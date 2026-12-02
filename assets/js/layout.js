// Shared page chrome. Load this synchronously in <head> (no defer/async):
//   <script src="/assets/js/layout.js"></script>
// It applies the saved theme before first paint and defines two elements,
// <site-header></site-header> and <site-footer></site-footer>, which replace
// themselves with the real <header>/<footer> as the parser reaches them.
// Language and current page are read from the URL (/en/about.html -> en, about).
(function () {
    // --- Theme: set before anything renders to avoid a light/dark flash ---
    var root = document.documentElement;
    var savedTheme = localStorage.getItem("theme");
    if (savedTheme) {
        root.classList.add(savedTheme);
    } else if (window.matchMedia("(prefers-color-scheme: dark)").matches) {
        root.classList.add("dark-mode");
    } else {
        root.classList.add("light-mode");
    }

    var NAME = "Jeong Young Choi";
    var PAGES = ["about", "projects", "research", "contact"];
    var NAV_LABELS = {
        en: { about: "About", projects: "Projects", research: "Research", contact: "Contact" },
        ko: { about: "소개", projects: "프로젝트", research: "연구", contact: "연락처" }
    };
    var LANGUAGES = [
        { code: "en", label: "English" },
        { code: "ko", label: "한국어" }
    ];
    var SOCIALS = [
        {
            label: "LinkedIn",
            href: "https://linkedin.com/in/jeongyoungchoi",
            light: "/assets/images/icons/LI-In-Bug.png",
            dark: "/assets/images/icons/InBug-White.png"
        },
        {
            label: "Google Scholar",
            href: "https://scholar.google.com/citations?user=NcIF9NEAAAAJ&hl=en",
            light: "/assets/images/icons/Google_Scholar_logo.svg",
            dark: "/assets/images/icons/Google_Scholar_logo.svg"
        }
    ];

    // "/ko/research.html" -> lang "ko", file "research.html"; "/" -> "en", "".
    var match = window.location.pathname.match(/^\/(en|ko)\/(.*)$/);
    var lang = match ? match[1] : "en";
    var file = match ? match[2] : "";
    if (file === "index.html") file = "";

    var ICON_SUN = '<svg class="icon-sun" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle><line x1="12" y1="2" x2="12" y2="4"></line><line x1="12" y1="20" x2="12" y2="22"></line><line x1="4.93" y1="4.93" x2="6.34" y2="6.34"></line><line x1="17.66" y1="17.66" x2="19.07" y2="19.07"></line><line x1="2" y1="12" x2="4" y2="12"></line><line x1="20" y1="12" x2="22" y2="12"></line><line x1="4.93" y1="19.07" x2="6.34" y2="17.66"></line><line x1="17.66" y1="6.34" x2="19.07" y2="4.93"></line></svg>';
    var ICON_MOON = '<svg class="icon-moon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>';

    function headerHTML() {
        var langLinks = LANGUAGES.map(function (l) {
            return '<a href="/' + l.code + "/" + file + '">' + l.label + "</a>";
        }).join("");
        var navLinks = PAGES.map(function (page) {
            return '<a href="/' + lang + "/" + page + '.html">' + NAV_LABELS[lang][page] + "</a>";
        }).join("");

        return (
            '<div class="header-controls">' +
                '<div class="lang-dropdown">' +
                    '<button class="lang-dropbtn">Language ▼</button>' +
                    '<div class="lang-dropdown-content">' + langLinks + "</div>" +
                "</div>" +
                '<button id="mode-toggle" aria-label="Toggle dark/light mode" aria-pressed="false">' + ICON_SUN + ICON_MOON + "</button>" +
            "</div>" +
            '<h1><a href="/' + lang + '/" aria-label="' + NAME + '">' + NAME + "</a></h1>" +
            "<nav>" + navLinks + "</nav>"
        );
    }

    function footerHTML() {
        var socials = SOCIALS.map(function (s) {
            return (
                '<div class="socials">' +
                    '<a href="' + s.href + '" target="_blank" rel="noopener" aria-label="' + s.label + '">' +
                        '<img class="light-icon" src="' + s.light + '" alt="' + s.label + ' logo light mode"/>' +
                        '<img class="dark-icon" src="' + s.dark + '" alt="' + s.label + ' logo dark mode"/>' +
                    "</a>" +
                "</div>"
            );
        }).join("");
        return (
            '<div class="socials-container">' + socials + "</div>" +
            "<p>&copy; " + new Date().getFullYear() + " " + NAME + "</p>"
        );
    }

    // Each placeholder swaps itself for a plain <header>/<footer>, so the
    // existing CSS (sticky header etc.) and main.js see the same DOM as before.
    function defineReplacing(tagName, realTag, buildHTML) {
        customElements.define(tagName, class extends HTMLElement {
            connectedCallback() {
                var node = document.createElement(realTag);
                node.innerHTML = buildHTML();
                this.replaceWith(node);
            }
        });
    }

    defineReplacing("site-header", "header", headerHTML);
    defineReplacing("site-footer", "footer", footerHTML);
})();
