(function () {
    var DATA_BASE = "/assets/data/";
    var lang = document.documentElement.lang || "en";

    function fetchJSON(name) {
        return fetch(DATA_BASE + name).then(function (res) { return res.json(); });
    }

    // Publication types shown on tags and filter buttons; untranslated types
    // fall back to the raw value from research.json.
    var TYPE_LABELS = {
        ko: { Journal: "학술지", Dissertation: "학위논문" }
    };

    function typeLabel(type) {
        return (TYPE_LABELS[lang] && TYPE_LABELS[lang][type]) || type;
    }

    function el(tag, className, html) {
        var node = document.createElement(tag);
        if (className) node.className = className;
        if (html !== undefined) node.innerHTML = html;
        return node;
    }

    function renderEducation(container, education, schools) {
        education.forEach(function (entry) {
            var school = schools[entry.school_id];
            var degree = (entry.degree && entry.degree[lang]) || "";
            var field = entry.field && entry.field[lang] ? " " + entry.field[lang] : "";

            var card = el("div", "education-card");
            var main = el("div", "education-card-main");
            main.appendChild(el("div", "education-card-main-logo", '<img src="/assets/images/icons/' + school.image + '"/>'));
            main.appendChild(el("p", null,
                "<b>" + school.name[lang] + "</b><br>" +
                entry.start_year + " - " + entry.end_year + "<br>" +
                degree + field
            ));
            card.appendChild(main);

            var details = el("div", "education-card-details");
            if (entry.details && entry.details[lang]) {
                details.appendChild(el("p", null, entry.details[lang]));
            }
            if (entry.thesis) {
                var label = lang === "ko" ? "학위논문:" : "Thesis:";
                details.appendChild(el("p", null, label + " " + entry.thesis));
            }
            card.appendChild(details);
            container.appendChild(card);
        });
    }

    function renderExperience(container, experience, schools) {
        experience.forEach(function (entry) {
            var company = schools[entry.company_id];

            var card = el("div", "experience-card");
            var main = el("div", "experience-card-main");
            main.appendChild(el("div", "experience-card-main-logo", '<img src="/assets/images/icons/' + company.image + '"/>'));
            main.appendChild(el("p", null,
                "<b>" + company.name[lang] + "</b><br>" +
                entry.start_year + " - " + entry.end_year + "<br>" +
                entry.position[lang]
            ));
            card.appendChild(main);

            var details = el("div", "experience-card-details", (entry.details && entry.details[lang]) || "");
            card.appendChild(details);
            container.appendChild(card);
        });
    }

    function authorHTML(authorName, authors, showOrcid) {
        var author = authors[authorName] || { name: authorName };
        var html = authorName === "Jeong Young Choi" ? "<strong>" + author.name + "</strong>" : author.name;
        if (showOrcid && author.orcid) {
            html += ' <a href="https://orcid.org/' + author.orcid + '" target="_blank" rel="noopener" class="orcid-link">' +
                '<img src="/assets/images/icons/ORCID-iD_icon-vector.svg" alt="ORCID logo" class="orcid-icon"/></a>';
        }
        return html;
    }

    function publicationCard(item, authors) {
        var card = el("div", "publication-card");
        card.id = "research-item-" + item.index;

        if (item.thumbnail) {
            var readLabel = lang === "ko" ? "논문 읽기" : "Read paper";
            var dlLabel = lang === "ko" ? "논문 받기" : "Download paper";
            card.appendChild(el("div", "abstract-graphic",
                '<img src="' + item.thumbnail + '" alt="Publication ' + item.index + ' Thumbnail">' +
                '<div class="overlay-read-paper">' + readLabel + '</div>' +
                '<div class="overlay-download-paper">' + dlLabel + '</div>'
            ));
        }

        var content = el("div", "publication-content");
        var heading = el("h3", null, item.title);
        if (item.url) {
            var link = el("a", null);
            link.href = item.url;
            link.target = "_blank";
            link.rel = "noopener";
            link.appendChild(heading);
            content.appendChild(link);
        } else {
            content.appendChild(heading);
        }

        var authorsHTML = item.authors.map(function (a) {
            return authorHTML(a, authors, item.type === "Journal");
        }).join(", ");
        content.appendChild(el("p", null, authorsHTML));

        if (item.type === "Journal") {
            content.appendChild(el("p", null,
                "<em>" + item.journal + "</em>, vol. " + item.volume + ": no. " + item.number +
                ", pp. " + item.pages + ", " + item.publisher + ", " + item.year + "."
            ));
        } else if (item.type === "Dissertation") {
            content.appendChild(el("p", null, item.detail[lang]));
        }

        var tags = el("div", "publication-tags-container");
        tags.appendChild(el("div", "publication-tag", typeLabel(item.type)));
        (item.keywords || []).forEach(function (keyword) {
            tags.appendChild(el("div", "publication-tag", keyword));
        });
        if (item.pdf) {
            var pdfLink = el("a", "download-pdf", '<img src="/assets/images/icons/PDF_icon.svg" alt="PDF logo"/>');
            pdfLink.href = item.pdf;
            pdfLink.setAttribute("download", item.title + ".pdf");
            pdfLink.target = "_blank";
            tags.appendChild(pdfLink);
        }
        content.appendChild(tags);

        card.appendChild(content);
        return card;
    }

    function renderPublications(container, research, authors, featuredOnly) {
        research.forEach(function (item) {
            if (featuredOnly && !item.featured) return;
            var card = publicationCard(item, authors);
            card._item = item;
            container.appendChild(card);
        });
    }

    // Lowercase and strip accents so "zurich" matches "Zürich".
    function normalize(text) {
        return String(text).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    }

    function searchText(item, authors) {
        var div = document.createElement("div");
        div.innerHTML = (item.detail && item.detail[lang]) || "";
        return normalize([
            item.title,
            item.authors.map(function (a) { return (authors[a] && authors[a].name) || a; }).join(" "),
            (item.keywords || []).join(" "),
            item.type, typeLabel(item.type),
            item.journal || "", item.publisher || "", item.year || "",
            div.textContent
        ].join(" "));
    }

    var SEARCH_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>';

    // Search box + type filter buttons above the full publication list.
    function setupPublicationControls(container, research, authors) {
        var ko = lang === "ko";
        var cards = Array.prototype.slice.call(container.querySelectorAll(".publication-card"));
        cards.forEach(function (card) { card._search = searchText(card._item, authors); });

        var types = [];
        research.forEach(function (item) {
            if (types.indexOf(item.type) === -1) types.push(item.type);
        });

        var controls = el("div", "pub-controls");
        controls.setAttribute("role", "search");

        var searchLabel = el("label", "pub-search", SEARCH_ICON);
        var input = document.createElement("input");
        input.type = "search";
        input.placeholder = ko ? "제목, 저자, 키워드 검색" : "Search title, author, keyword…";
        input.setAttribute("aria-label", ko ? "논문 검색" : "Search publications");
        searchLabel.appendChild(input);
        controls.appendChild(searchLabel);

        var filters = el("div", "pub-filters");
        filters.setAttribute("role", "group");
        filters.setAttribute("aria-label", ko ? "유형별 필터" : "Filter by type");
        [""].concat(types).forEach(function (type) {
            var count = type ? research.filter(function (i) { return i.type === type; }).length : research.length;
            var label = type ? typeLabel(type) : (ko ? "전체" : "All");
            var btn = el("button", "pub-filter", label + ' <span class="pub-filter-count">' + count + "</span>");
            btn.type = "button";
            btn.dataset.type = type;
            btn.setAttribute("aria-pressed", type === "" ? "true" : "false");
            filters.appendChild(btn);
        });
        controls.appendChild(filters);

        var status = el("p", "pub-status");
        status.setAttribute("aria-live", "polite");
        controls.appendChild(status);

        var empty = el("p", "pub-empty", ko ? "검색 결과가 없습니다." : "No publications match your search.");
        empty.hidden = true;

        container.parentNode.insertBefore(controls, container);
        container.parentNode.insertBefore(empty, container.nextSibling);

        var activeType = "";

        function apply() {
            var terms = normalize(input.value).split(/\s+/).filter(Boolean);
            var shown = 0;
            cards.forEach(function (card) {
                var match = (!activeType || card._item.type === activeType) &&
                    terms.every(function (t) { return card._search.indexOf(t) !== -1; });
                card.hidden = !match;
                if (match) shown++;
            });
            empty.hidden = shown > 0;
            status.textContent = ko
                ? "논문 " + shown + "편"
                : shown + (shown === 1 ? " publication" : " publications");
        }

        input.addEventListener("input", apply);
        filters.addEventListener("click", function (event) {
            var btn = event.target.closest(".pub-filter");
            if (!btn) return;
            activeType = btn.dataset.type;
            filters.querySelectorAll(".pub-filter").forEach(function (b) {
                b.setAttribute("aria-pressed", b === btn ? "true" : "false");
            });
            apply();
        });

        apply();
    }

    async function init() {
        var eduContainer = document.getElementById("education-list");
        var expContainer = document.getElementById("experience-list");
        var pubContainer = document.getElementById("publications-list");
        var featuredContainer = document.getElementById("featured-list");

        if (eduContainer || expContainer) {
            var schools = await fetchJSON("schools.json");
            if (eduContainer) {
                renderEducation(eduContainer, await fetchJSON("education.json"), schools);
                if (window.Reveal) window.Reveal.watch(eduContainer.querySelectorAll(".education-card"));
            }
            if (expContainer) {
                renderExperience(expContainer, await fetchJSON("experience.json"), schools);
                if (window.Reveal) window.Reveal.watch(expContainer.querySelectorAll(".experience-card"));
            }
        }

        if (pubContainer || featuredContainer) {
            var authors = await fetchJSON("authors.json");
            var research = await fetchJSON("research.json");
            if (pubContainer) {
                renderPublications(pubContainer, research, authors, false);
                setupPublicationControls(pubContainer, research, authors);
                if (window.Reveal) window.Reveal.watch(pubContainer.querySelectorAll(".publication-card"));
            }
            if (featuredContainer) {
                renderPublications(featuredContainer, research, authors, true);
                if (window.Reveal) window.Reveal.watch(featuredContainer.querySelectorAll(".publication-card"));
            }
        }
    }

    document.addEventListener("DOMContentLoaded", init);
})();
