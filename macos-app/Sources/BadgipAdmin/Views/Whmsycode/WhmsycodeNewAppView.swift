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
                  <a class="btn-primary" id="nav-download" href="#">Download</a>
                </div>
              </nav>
            </header>
            <main>
              <section class="container hero">
                <div class="hero-copy">
                  <p class="hero-eyebrow" id="hero-eyebrow">\(title)</p>
                  <h1 class="hero-title">
                    <span id="hero-title-line1"></span><br>
                    <em id="hero-title-line2"></em>
                  </h1>
                  <p class="hero-subtitle" id="hero-subtitle"></p>
                  <div class="hero-actions">
                    <div class="store-badges">
                      <a class="store-icon" id="store-apple" href="#" aria-label="Download on the App Store">
                        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.05 12.04c-.03-2.9 2.37-4.29 2.48-4.36-1.35-1.98-3.46-2.25-4.21-2.28-1.79-.18-3.5 1.05-4.41 1.05-.91 0-2.31-1.03-3.8-1-1.96.03-3.77 1.14-4.78 2.9-2.04 3.54-.52 8.78 1.46 11.65.97 1.4 2.12 2.97 3.63 2.91 1.46-.06 2.01-.94 3.77-.94 1.76 0 2.26.94 3.8.91 1.57-.03 2.56-1.42 3.52-2.83 1.11-1.62 1.57-3.19 1.59-3.27-.03-.01-3.05-1.17-3.08-4.64zM14.2 4.56c.8-.98 1.35-2.33 1.2-3.69-1.16.05-2.57.78-3.4 1.75-.74.86-1.39 2.25-1.22 3.57 1.3.1 2.62-.66 3.42-1.63z"/></svg>
                      </a>
                      <a class="store-icon" id="store-google" href="#" aria-label="Get it on Google Play">
                        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 20.5V3.5c0-.86.93-1.4 1.66-.96l14.49 8.5c.72.42.72 1.46 0 1.88l-14.49 8.5C3.93 21.9 3 21.36 3 20.5z"/></svg>
                      </a>
                    </div>
                  </div>
                </div>
                <div class="hero-media hero-media--phone">
                  <div class="hero-phone">
                    <img id="hero-phone-img" src="" alt="\(title) app">
                  </div>
                </div>
              </section>
              <section class="container section-media">
                <div class="screenshot-strip" id="screenshot-strip" data-reveal-stagger></div>
              </section>
              <section class="container section" id="features-section">
                <h2 class="section-heading reveal">What it does</h2>
                <div class="app-grid" id="features-grid" data-reveal-stagger></div>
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
