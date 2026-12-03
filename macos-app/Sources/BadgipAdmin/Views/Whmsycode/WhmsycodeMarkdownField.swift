import SwiftUI
import UniformTypeIdentifiers

/// Uploads a Markdown file straight to the whmsycode.com-website repo via the
/// Contents API (same no-local-git mechanism as `WhmsycodeImageField`), used
/// for an app page's "How it works" section. The file always lands at
/// `<slug>/how-it-works.md`; `howItWorksUrl` is written as the absolute,
/// root-relative path the live page's renderApp fetches. Unlike the image
/// fields there's no compression and no "choose existing" — a how-it-works
/// doc is per-app and authored as a plain `.md` the user picks.
struct WhmsycodeMarkdownField: View {
    let slug: String
    let service: WhmsycodeGitHubService
    @Binding var howItWorksUrl: String

    @State private var isUploading = false
    @State private var uploadError: String?
    @State private var isPickingFile = false

    private var repoPath: String { "\(slug)/how-it-works.md" }
    private var storedPath: String { "/\(slug)/how-it-works.md" }

    private var allowedTypes: [UTType] {
        var types: [UTType] = [.plainText, .text]
        if let md = UTType(filenameExtension: "md") { types.insert(md, at: 0) }
        if let markdown = UTType(filenameExtension: "markdown") { types.append(markdown) }
        return types
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text("How it works (.md file)").font(.caption).foregroundStyle(.secondary)
            HStack {
                Image(systemName: howItWorksUrl.isEmpty ? "doc.text" : "doc.text.fill")
                    .foregroundStyle(howItWorksUrl.isEmpty ? Color.secondary : Color.green)
                TextField("No file uploaded yet", text: $howItWorksUrl)
                    .textFieldStyle(.badgip)
                    .disabled(true)
                if isUploading {
                    ProgressView().controlSize(.small)
                } else {
                    Menu {
                        Button(howItWorksUrl.isEmpty ? "Upload .md…" : "Replace .md…") { isPickingFile = true }
                        if !howItWorksUrl.isEmpty {
                            Button("Remove", role: .destructive) { howItWorksUrl = "" }
                        }
                    } label: {
                        Image(systemName: "square.and.arrow.up")
                    }
                    .menuStyle(.borderlessButton)
                    .frame(width: 20)
                }
            }
            Text("Shown in a collapsible \u{201C}How it works?\u{201D} section on the app page. Standard Markdown — headings, lists, links, images, code.")
                .font(.caption2)
                .foregroundStyle(.secondary)
            if let uploadError {
                Text(uploadError).font(.caption2).foregroundStyle(.red)
            }
        }
        .fileImporter(isPresented: $isPickingFile, allowedContentTypes: allowedTypes) { result in
            handlePicked(result)
        }
    }

    private func handlePicked(_ result: Result<URL, Error>) {
        switch result {
        case .failure(let error):
            uploadError = error.localizedDescription
        case .success(let url):
            Task { await upload(from: url) }
        }
    }

    private func upload(from url: URL) async {
        isUploading = true
        uploadError = nil
        defer { isUploading = false }

        guard url.startAccessingSecurityScopedResource() else {
            uploadError = "Couldn't access the selected file."
            return
        }
        defer { url.stopAccessingSecurityScopedResource() }

        do {
            let data = try Data(contentsOf: url)
            try await service.uploadFile(path: repoPath, data: data, commitMessage: "Update how-it-works.md for \(slug)")
            howItWorksUrl = storedPath
        } catch {
            uploadError = error.localizedDescription
        }
    }
}
