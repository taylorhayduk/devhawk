// The header on every page: the app, the project review and the contact page.
const LINKS = [["Weather", "/"], ["Project Review", "/review/index.html"], ["Contact", "/contact/index.html"]];
const page = (path) => path.replace(/index\.html$/, "");

customElements.define("site-header", class extends HTMLElement {
  connectedCallback() {
    const links = LINKS.map(([name, href]) =>
      `<a href="${href}"${page(href) === page(location.pathname) ? ' aria-current="page"' : ""} aria-label="${name}">${name.replace("Project ", "<span>Project </span>")}</a>`).join("");
    this.attachShadow({ mode: "open" }).innerHTML = `<style>
      :host { position: sticky; top: 0; z-index: 5; display: block; background: #0e1b2b; }
      header { display: flex; align-items: center; justify-content: space-between; gap: 8px; height: 56px;
        padding: 0 max(1rem, 2vw); font: 600 16px/1 system-ui, sans-serif; }
      .me { display: flex; align-items: center; gap: 10px; }
      img { border-radius: 50%; }
      nav { display: flex; gap: 4px; }
      a { color: #fff; text-decoration: none; white-space: nowrap; }
      nav a { padding: 14px; border-radius: 8px; }
      nav a:hover { background: #22364d; }
      nav a[aria-current] { background: #ffd54a; color: #14202d; }
      a:focus-visible { outline: 3px solid #7db8f5; outline-offset: 2px; }
      @media (max-width: 520px) { nav span { display: none; } header { font-size: 13px; padding: 0 10px; gap: 4px; } .me { gap: 6px; } img { width: 26px; height: 26px; } nav { gap: 0; } nav a { padding: 14px 7px; } }
      @media (max-width: 360px) { header { font-size: 11px; padding: 0 6px; gap: 2px; } .me { gap: 4px; } img { width: 22px; height: 22px; } nav a { padding: 14px 4px; } }
    </style><header><a class="me" href="/"><img src="/taylor.jpg" alt="" width="32" height="32">Taylor Hayduk</a><nav aria-label="Site">${links}</nav></header>`;
  }
});
