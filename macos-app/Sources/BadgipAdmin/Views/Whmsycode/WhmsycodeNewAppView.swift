import SwiftUI

struct WhmsycodeNewAppView: View {
    let service: WhmsycodeGitHubService
    var onCreate: (WhmsycodeManifestEntry) -> Void

    @Environment(\.dismiss) private var dismiss

    @State private var title = ""
    @State private var slug = ""
    @State private var tagline = ""
    @State private var isCreating = false
    @State private var errorMessage: String?
    // Tracks whether the slug has diverged from title's auto-derived value,
    // so typing more into Title after a manual slug edit doesn't silently
    // stomp it back.
    @State private var userEditedSlug = false

    private var slugIsValid: Bool {
        slug.range(of: "^[a-z0-9]+(-[a-z0-9]+)*$", options: .regularExpression) != nil
    }
    private var canCreate: Bool { !title.isEmpty && slugIsValid && !tagline.isEmpty }

    var body: some View {
        EditorSheet(
            title: "New App",
            isSaving: isCreating,
            canSave: canCreate,
            hasChanges: true,
            onCancel: { dismiss() },
            onSave: { Task { await create() } }
        ) {
            EditorCard(title: "Basics") {
                LabeledField(label: "Title", text: $title)
                    .onChange(of: title) { newValue in
                        if !userEditedSlug {
                            slug = Self.slugify(newValue)
                        }
                    }
                LabeledField(label: "URL slug (whmsycode.com/…)", text: $slug)
                    .onChange(of: slug) { newValue in
                        if newValue != Self.slugify(title) {
                            userEditedSlug = true
                        }
                    }
                LabeledField(label: "Tagline (shown on the homepage app card)", text: $tagline, multiline: true)
                if !slug.isEmpty, !slugIsValid {
                    Text("Slug must be lowercase letters, numbers, and hyphens only.")
                        .font(.caption)
                        .foregroundStyle(.red)
                }
            }
            if let errorMessage {
                Text(errorMessage).foregroundStyle(.red).font(.caption)
            }
        }
    }

    private static func slugify(_ text: String) -> String {
        text.lowercased()
            .replacingOccurrences(of: "[^a-z0-9]+", with: "-", options: .regularExpression)
            .trimmingCharacters(in: CharacterSet(charactersIn: "-"))
    }

    private func create() async {
        isCreating = true
        errorMessage = nil
        do {
            // Guard against overwriting an existing app's files with a blank
            // scaffold — must happen before any uploadFile call.
            let existingManifest = try await service.fetchManifest()
            guard !existingManifest.contains(where: { $0.slug == slug }) else {
                errorMessage = "An app with slug \"\(slug)\" already exists — choose a different slug."
                isCreating = false
                return
            }

            var content = WhmsycodeAppContent()
            content.title = title
            content.eyebrow = title
            content.heroTitleLine1 = title
            content.subtitle = tagline
            content.appStoreUrl = "#"
            content.supportEmail = "hello@whmsycode.com"
            content.privacyUrl = "/\(slug)/privacy"
            try await service.saveAppContent(content, slug: slug, commitMessage: "Scaffold content.json for \(slug)")

            try await service.uploadFile(
                path: "\(slug)/index.html",
                data: Data(Self.pageShellHTML(title: title, slug: slug).utf8),
                commitMessage: "Scaffold index.html for \(slug)"
            )

            // Privacy lives in its own folder (the site's convention).
            var privacy = WhmsycodePrivacyContent()
            privacy.supportEmail = "hello@whmsycode.com"
            privacy.privacy = WhmsycodeLegalDocument(updated: "[PLACEHOLDER DATE]", sections: [])
            try await service.saveAppPrivacy(privacy, slug: slug, commitMessage: "Scaffold privacy content for \(slug)")
            try await service.uploadFile(
                path: "\(slug)/privacy/index.html",
                data: Data(Self.privacyShellHTML(title: title).utf8),
                commitMessage: "Scaffold privacy page for \(slug)"
            )

            var manifest = existingManifest
            let entry = WhmsycodeManifestEntry(
                slug: slug,
                title: title,
                tagline: tagline,
                icon: String(title.prefix(2)).uppercased()
            )
            manifest.append(entry)
            try await service.saveManifest(manifest, commitMessage: "Add \(title) to apps manifest")

            // Best-effort SEO nicety.
            try? await service.addSitemapEntry(slug: slug)

            onCreate(entry)
        } catch {
            errorMessage = error.localizedDescription
        }
        isCreating = false
    }

    // Matches the live app-page template (hero → screenshot strip → features),
    // driven by content.json via content.js's renderApp. Keep in sync with the
    // hand-built pages if those conventions evolve.
    private static func pageShellHTML(title: String, slug: String) -> String {
        """
        <!DOCTYPE html>
        <html lang="en">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>\(title) | WHMSYCODE</title>
          <meta name="theme-color" content="#0a0a0c">
          <link rel="icon" type="image/png" href="/assets/img/favicon.png">
          <link rel="apple-touch-icon" href="/assets/img/apple-touch-icon.png">
          <meta property="og:type" content="website">
          <meta property="og:site_name" content="WHMSYCODE">
          <meta property="og:title" content="\(title)">
          <meta property="og:url" content="https://whmsycode.com/\(slug)">
          <meta property="og:image" content="https://whmsycode.com/assets/img/og-default.png">
          <meta name="twitter:card" content="summary_large_image">
          <link rel="stylesheet" href="/assets/css/styles.css">
        </head>
        <body data-page="app">
          <div class="page-card">
            <header class="site-header">
              <nav class="nav container">
                <a class="nav-brand" href="/">
                  <svg class="nav-brand-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>
                  <span data-nav-brand>WHMSYCODE</span>
                </a>
                <div class="nav-links">
                  <a href="/#apps">Apps</a>
                  <a href="mailto:hello@whmsycode.com" data-support-email>Contact</a>
                </div>
              </nav>
            </header>
            <main>
              <section class="container hero">
                <div class="hero-copy">
                  <img class="hero-logo" id="hero-logo" alt="" width="64" height="64" hidden>
                  <p class="hero-eyebrow" id="hero-eyebrow">\(title)</p>
                  <h1 class="hero-title">
                    <span id="hero-title-line1"></span><br>
                    <em id="hero-title-line2"></em>
                  </h1>
                  <p class="hero-subtitle" id="hero-subtitle"></p>
                  <div class="hero-actions">
                    <!-- Download CTAs (App Store / Google Play badges, GitHub pill) filled by renderApp from content.json. -->
                    <div class="store-badges" id="store-badges"></div>
                    <!-- Shown by renderApp only when content.json sets howItWorksUrl. -->
                    <button class="how-it-works-toggle" id="how-it-works-toggle" type="button" aria-controls="how-it-works" aria-expanded="false" hidden>
                      How it works?
                      <svg class="chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
                    </button>
                  </div>
                </div>
                <div class="hero-media hero-media--phone">
                  <div class="hero-phone">
                    <img id="hero-phone-img" src="" alt="\(title) app">
                  </div>
                </div>
              </section>
              <!-- Collapsible "How it works" — body rendered by renderApp from content.json's howItWorksUrl (.md). -->
              <section class="container how-it-works" id="how-it-works" aria-hidden="true">
                <div class="how-it-works-inner">
                  <div class="how-it-works-content" id="how-it-works-content"></div>
                </div>
              </section>
              <section class="container section-media">
                <div class="screenshot-strip" id="screenshot-strip" data-reveal-stagger></div>
              </section>
              <section class="container section" id="features-section">
                <h2 class="section-heading reveal">What it does</h2>
                <div class="app-grid" id="features-grid" data-reveal-stagger></div>
              </section>
              <!-- Credits — populated by renderApp from content.json's "credits". Hidden when empty. -->
              <section class="container section credits-section" id="credits-section" style="display:none">
                <h2 class="section-heading reveal">Credits</h2>
                <ul class="credits-list" id="credits-list"></ul>
              </section>
            </main>
            <footer class="footer container">
              <div class="footer-inner">
                <p class="footer-copy" data-footer-copyright>&copy; 2026 WHMSYCODE. All rights reserved.</p>
                <div class="footer-links">
                  <a id="app-privacy-link" href="/\(slug)/privacy">Privacy</a>
                  <a href="mailto:hello@whmsycode.com" data-support-email>Contact</a>
                </div>
              </div>
            </footer>
          </div>
          <script type="module">
            import { renderApp } from "/assets/js/content.js";
            import { initScrollReveal } from "/assets/js/animations.js";
            renderApp().then(initScrollReveal);
          </script>
        </body>
        </html>
        """
    }

    private static func privacyShellHTML(title: String) -> String {
        """
        <!DOCTYPE html>
        <html lang="en">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>Privacy Policy — \(title) | WHMSYCODE</title>
          <meta name="theme-color" content="#0a0a0c">
          <link rel="icon" type="image/png" href="/assets/img/favicon.png">
          <link rel="stylesheet" href="/assets/css/styles.css">
        </head>
        <body data-page="legal">
          <div class="page-card">
            <header class="site-header">
              <nav class="nav container">
                <a class="nav-brand" href="/">
                  <svg class="nav-brand-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>
                  <span data-nav-brand>WHMSYCODE</span>
                </a>
                <div class="nav-links">
                  <a href="/#apps">Apps</a>
                  <a href="mailto:hello@whmsycode.com" data-support-email>Contact</a>
                </div>
              </nav>
            </header>
            <main>
              <article class="container content-page">
                <h1>Privacy Policy</h1>
                <p class="updated" id="legal-updated">Last updated: —</p>
                <p>This policy covers <strong>\(title)</strong>, made by WHMSYCODE.</p>
                <div id="legal-sections"></div>
                <p>Questions about this policy? Email <a data-support-email data-support-email-text href="mailto:hello@whmsycode.com">hello@whmsycode.com</a>.</p>
              </article>
            </main>
            <footer class="footer container">
              <div class="footer-inner">
                <p class="footer-copy" data-footer-copyright>&copy; 2026 WHMSYCODE. All rights reserved.</p>
                <div class="footer-links">
                  <a href="mailto:hello@whmsycode.com" data-support-email>Contact</a>
                </div>
              </div>
            </footer>
          </div>
          <script type="module">
            import { renderLegal } from "/assets/js/content.js";
            import { initScrollReveal } from "/assets/js/animations.js";
            renderLegal("privacy").then(initScrollReveal);
          </script>
        </body>
        </html>
        """
    }
}
