import SwiftUI

struct WhmsycodeAppEditorView: View {
    let slug: String
    let service: WhmsycodeGitHubService
    var onSave: (WhmsycodeManifestEntry) -> Void

    @Environment(\.dismiss) private var dismiss

    @State private var content = WhmsycodeAppContent()
    @State private var original = WhmsycodeAppContent()
    @State private var privacyContent = WhmsycodePrivacyContent()
    @State private var originalPrivacy = WhmsycodePrivacyContent()
    @State private var manifestEntry = WhmsycodeManifestEntry()
    @State private var originalManifest = WhmsycodeManifestEntry()
    @State private var isLoading = true
    @State private var isSaving = false
    @State private var loadError: String?
    @State private var errorMessage: String?

    private var hasChanges: Bool {
        content != original || privacyContent != originalPrivacy || manifestEntry != originalManifest
    }

    var body: some View {
        Group {
            if isLoading {
                ProgressView().frame(width: 640, height: 720)
            } else if let loadError {
                VStack(spacing: 12) {
                    Text(loadError).foregroundStyle(.secondary).multilineTextAlignment(.center)
                    Button("Close") { dismiss() }.buttonStyle(.badgipSecondary)
                }
                .padding(24)
                .frame(width: 640, height: 720)
            } else {
                EditorSheet(
                    title: "Edit \(content.title.isEmpty ? slug : content.title)",
                    isSaving: isSaving,
                    canSave: hasChanges,
                    hasChanges: hasChanges,
                    onCancel: { dismiss() },
                    onSave: { Task { await save() } }
                ) {
                    EditorCard(title: "Hero") {
                        LabeledField(label: "App title (used in meta/tab title)", text: $content.title)
                        LabeledField(label: "Eyebrow", text: $content.eyebrow)
                        LabeledField(label: "Headline line 1", text: $content.heroTitleLine1)
                        LabeledField(label: "Headline line 2 (italic)", text: $content.heroTitleLine2)
                        LabeledField(label: "Subtitle", text: $content.subtitle, multiline: true)
                    }

                    EditorCard(title: "Store links") {
                        LabeledField(label: "App Store URL", text: $content.appStoreUrl)
                        LabeledField(label: "Google Play URL", text: $content.googlePlayUrl)
                        LabeledField(label: "GitHub URL (shows a \u{201C}View on GitHub\u{201D} button)", text: $content.githubUrl)
                        LabeledField(label: "Support email", text: $content.supportEmail)
                    }

                    EditorCard(title: "Homepage listing") {
                        LabeledField(label: "Tagline (homepage app card)", text: $manifestEntry.tagline, multiline: true)
                        LabeledField(label: "Meta chip (e.g. iOS · Photo & Video)", text: $manifestEntry.meta)
                        LabeledField(label: "Card icon (short text or /path to an image)", text: $manifestEntry.icon)
                        WhmsycodeImageField(
                            label: "Homepage banner (16:9 — used by the hero rotator)",
                            storedPath: $manifestEntry.banner,
                            service: service,
                            repoPath: { "\(slug)/img/\($0)" },
                            storedPathBuilder: { "/\(slug)/img/\($0)" }
                        )
                    }

                    EditorCard(title: "Images") {
                        WhmsycodeImageField(
                            label: "App logo (optional — shown above the eyebrow)",
                            storedPath: $content.logo,
                            service: service,
                            maxDimension: 512,
                            repoPath: { "\(slug)/img/\($0)" },
                            storedPathBuilder: { "/\(slug)/img/\($0)" }
                        )
                        WhmsycodeImageField(
                            label: "Hero mockup (vertical phone photo)",
                            storedPath: $content.heroImage,
                            service: service,
                            repoPath: { "\(slug)/img/\($0)" },
                            storedPathBuilder: { "/\(slug)/img/\($0)" }
                        )
                        WhmsycodeImageField(
                            label: "Social preview (og:image) — patches this page's meta tag directly",
                            storedPath: $content.ogImage,
                            service: service,
                            repoPath: { "\(slug)/img/\($0)" },
                            storedPathBuilder: { "/\(slug)/img/\($0)" },
                            onUploaded: { stored in
                                try await service.updateOgImageMetaTag(
                                    path: "\(slug)/index.html",
                                    absoluteImageURL: "https://whmsycode.com\(stored)",
                                    commitMessage: "Update og:image for \(slug)"
                                )
                            }
                        )
                    }

                    EditorCard(title: "Screenshots") {
                        WhmsycodeImageArrayField(
                            paths: $content.screenshots,
                            service: service,
                            repoPath: { "\(slug)/img/\($0)" },
                            storedPathBuilder: { "/\(slug)/img/\($0)" }
                        )
                    }

                    EditorCard(title: "Features") {
                        ForEach($content.features) { $feature in
                            WhmsycodeFeatureRowEditor(
                                feature: $feature,
                                service: service,
                                repoPath: { "\(slug)/img/\($0)" },
                                storedPathBuilder: { "/\(slug)/img/\($0)" }
                            ) {
                                content.features.removeAll { $0.id == feature.id }
                            }
                        }
                        Button {
                            content.features.append(WhmsycodeFeature())
                        } label: {
                            Label("Add feature", systemImage: "plus")
                        }
                        .buttonStyle(.badgipSecondary)
                    }

                    EditorCard(title: "How it works") {
                        WhmsycodeMarkdownField(
                            slug: slug,
                            service: service,
                            howItWorksUrl: $content.howItWorksUrl
                        )
                    }

                    EditorCard(title: "Credits") {
                        ForEach($content.credits) { $credit in
                            WhmsycodeCreditRowEditor(credit: $credit) {
                                content.credits.removeAll { $0.id == credit.id }
                            }
                        }
                        Button {
                            content.credits.append(WhmsycodeCredit())
                        } label: {
                            Label("Add credit", systemImage: "plus")
                        }
                        .buttonStyle(.badgipSecondary)
                    }

                    EditorCard(title: "Privacy Policy") {
                        LabeledField(label: "Last updated", text: $privacyContent.privacy.updated)
                        ForEach($privacyContent.privacy.sections) { $section in
                            LegalSectionRowEditor(section: $section) {
                                privacyContent.privacy.sections.removeAll { $0.id == section.id }
                            }
                        }
                        Button {
                            privacyContent.privacy.sections.append(WhmsycodeLegalSection())
                        } label: {
                            Label("Add section", systemImage: "plus")
                        }
                        .buttonStyle(.badgipSecondary)
                    }

                    if let errorMessage {
                        Text(errorMessage).foregroundStyle(.red).font(.caption)
                    }
                }
            }
        }
        .task { await load() }
    }

    private func load() async {
        isLoading = true
        loadError = nil
        do {
            var fetched = try await service.fetchAppContent(slug: slug)
            if fetched.privacyUrl.isEmpty { fetched.privacyUrl = "/\(slug)/privacy" }
            content = fetched
            original = fetched

            // Privacy lives in a separate file; tolerate its absence on older apps.
            let fetchedPrivacy = (try? await service.fetchAppPrivacy(slug: slug)) ?? WhmsycodePrivacyContent()
            privacyContent = fetchedPrivacy
            originalPrivacy = fetchedPrivacy

            // Manifest entry carries banner/meta/icon/tagline.
            let manifest = (try? await service.fetchManifest()) ?? []
            let entry = manifest.first(where: { $0.slug == slug }) ?? WhmsycodeManifestEntry(
                slug: slug,
                title: fetched.title,
                tagline: fetched.subtitle,
                icon: String(fetched.title.prefix(2)).uppercased()
            )
            manifestEntry = entry
            originalManifest = entry
        } catch {
            loadError = error.localizedDescription
        }
        isLoading = false
    }

    private func save() async {
        isSaving = true
        errorMessage = nil
        do {
            content.privacyUrl = "/\(slug)/privacy"
            privacyContent.supportEmail = content.supportEmail

            try await service.saveAppContent(content, slug: slug, commitMessage: "Update content for \(slug)")
            try await service.saveAppPrivacy(privacyContent, slug: slug, commitMessage: "Update privacy for \(slug)")

            // Sync the homepage manifest entry (title mirrors the app title;
            // tagline/meta/icon/banner come from the Homepage listing card).
            var manifest = try await service.fetchManifest()
            if let i = manifest.firstIndex(where: { $0.slug == slug }) {
                manifest[i].title = content.title
                manifest[i].tagline = manifestEntry.tagline
                manifest[i].icon = manifestEntry.icon
                manifest[i].banner = manifestEntry.banner
                manifest[i].meta = manifestEntry.meta
            } else {
                var entry = manifestEntry
                entry.slug = slug
                entry.title = content.title
                manifest.append(entry)
            }
            try await service.saveManifest(manifest, commitMessage: "Sync manifest entry for \(slug)")

            original = content
            originalPrivacy = privacyContent
            let saved = manifest.first(where: { $0.slug == slug }) ?? manifestEntry
            manifestEntry = saved
            originalManifest = saved
            onSave(saved)
        } catch {
            errorMessage = error.localizedDescription
        }
        isSaving = false
    }
}

private struct LegalSectionRowEditor: View {
    @Binding var section: WhmsycodeLegalSection
    var onDelete: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                LabeledField(label: "Heading", text: $section.heading)
                Button {
                    onDelete()
                } label: {
                    Image(systemName: "trash")
                }
                .buttonStyle(.badgipIcon(tint: .red))
            }
            LabeledField(label: "Body", text: $section.body, multiline: true)
            Divider()
        }
    }
}
