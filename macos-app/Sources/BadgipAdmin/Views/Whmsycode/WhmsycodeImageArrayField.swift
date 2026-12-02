import SwiftUI
import UniformTypeIdentifiers

/// Editor for an ordered list of whmsycode-repo image paths (an app's
/// screenshot strip). Uploads straight to the whmsycode repo via
/// `WhmsycodeGitHubService` — unlike the badgip-scoped `ImageArrayField` — or
/// reuses an already-committed image. Stored paths are absolute/root-relative.
struct WhmsycodeImageArrayField: View {
    @Binding var paths: [String]
    let service: WhmsycodeGitHubService
    var maxDimension: CGFloat = 2000
    let repoPath: (String) -> String
    let storedPathBuilder: (String) -> String

    @State private var isUploading = false
    @State private var uploadError: String?
    @State private var isPicking = false
    @State private var isChoosingExisting = false
    @State private var previewCacheBuster = 0

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            if !paths.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(paths, id: \.self) { path in
                            thumbnail(for: path)
                                .overlay(alignment: .topTrailing) {
                                    Button {
                                        paths.removeAll { $0 == path }
                                    } label: {
                                        Image(systemName: "xmark.circle.fill")
                                            .foregroundStyle(.white, .black.opacity(0.6))
                                    }
                                    .buttonStyle(.plain)
                                    .padding(2)
                                }
                        }
                    }
                }
            }

            HStack {
                if isUploading {
                    HStack { ProgressView().controlSize(.small); Text("Uploading…") }
                } else {
                    Menu("Add Screenshot") {
                        Button("Upload New Image…") { isPicking = true }
                        Button("Choose Existing Image…") { isChoosingExisting = true }
                    }
                    .buttonStyle(.badgipSecondary)
                    .controlSize(.small)
                    .fixedSize()
                }
                if let uploadError {
                    Text(uploadError).font(.caption2).foregroundStyle(.red)
                }
            }
        }
        .fileImporter(isPresented: $isPicking, allowedContentTypes: [.image]) { result in
            if case .success(let url) = result { Task { await upload(from: url) } }
            if case .failure(let error) = result { uploadError = error.localizedDescription }
        }
        .sheet(isPresented: $isChoosingExisting) {
            WhmsycodeExistingImagePicker(service: service) { picked in
                if !paths.contains(picked) { paths.append(picked) }
            }
        }
    }

    @ViewBuilder
    private func thumbnail(for path: String) -> some View {
        let trimmed = path.hasPrefix("/") ? String(path.dropFirst()) : path
        let url = URL(string: "https://raw.githubusercontent.com/\(WhmsycodeGitHubService.owner)/\(WhmsycodeGitHubService.repo)/\(WhmsycodeGitHubService.branch)/\(trimmed)?v=\(previewCacheBuster)")
        Group {
            if let url {
                AsyncImage(url: url) { phase in
                    switch phase {
                    case .success(let image): image.resizable().aspectRatio(contentMode: .fill)
                    case .failure:
                        RoundedRectangle(cornerRadius: 6).fill(Color.badgipSurfaceHover)
                            .overlay(Image(systemName: "exclamationmark.triangle").foregroundStyle(.secondary))
                    default: ProgressView().controlSize(.small)
                    }
                }
            } else {
                RoundedRectangle(cornerRadius: 6).fill(Color.badgipSurfaceHover)
            }
        }
        .frame(width: 64, height: 64)
        .clipShape(RoundedRectangle(cornerRadius: 6))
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
            let rawData = try Data(contentsOf: url)
            let data = ImageCompressor.compress(rawData, maxDimension: maxDimension)
            let filename = url.lastPathComponent
            let repo = repoPath(filename)
            let stored = storedPathBuilder(filename)
            try await service.uploadFile(path: repo, data: data, commitMessage: "Update image: \(repo)")
            previewCacheBuster += 1
            if !paths.contains(stored) { paths.append(stored) }
        } catch {
            uploadError = error.localizedDescription
        }
    }
}
