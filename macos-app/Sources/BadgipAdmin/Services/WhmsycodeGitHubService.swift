import Foundation

enum WhmsycodeGitHubServiceError: LocalizedError {
    case missingPAT
    case requestFailed(String)

    var errorDescription: String? {
        switch self {
        case .missingPAT:
            return "No GitHub personal access token saved for whmsycode.com-website. Add one in the WHMSYCODE section."
        case .requestFailed(let message):
            return message
        }
    }
}

/// Mirrors GitHubService's Contents-API pattern (GET for sha, PUT base64
/// content, DELETE), but scoped to a second, separate repo. Kept as its own
/// standalone service rather than parameterizing GitHubService, so that
/// class's existing static owner/repo/branch constants — read directly by
/// every existing badgip-website image-upload path — stay untouched.
final class WhmsycodeGitHubService {
    static let owner = "pbadgi09"
    static let repo = "whmsycode.com-website"
    static let branch = "main"

    private var pat: String? {
        KeychainService.read(key: KeychainKey.whmsycodeGitHubPAT)
    }

    private func authorizedRequest(url: URL, method: String = "GET") throws -> URLRequest {
        guard let pat, !pat.isEmpty else { throw WhmsycodeGitHubServiceError.missingPAT }
        var request = URLRequest(url: url)
        request.httpMethod = method
        request.setValue("Bearer \(pat)", forHTTPHeaderField: "Authorization")
        request.setValue("application/vnd.github+json", forHTTPHeaderField: "Accept")
        request.setValue("2022-11-28", forHTTPHeaderField: "X-GitHub-Api-Version")
        // A GET and a DELETE/PUT to the Contents API hit the exact same URL
        // (only the method differs), and URLSession.shared's default cache
        // is keyed loosely enough that a GET immediately following a
        // write to the same path can come back serving that write's own
        // cached response instead of a fresh network hit — observed in
        // practice as a delete-retry's sha-fetch GET for an already-deleted
        // file returning that file's own prior delete-commit body instead
        // of a 404. Every one of these calls needs to be genuinely fresh.
        request.cachePolicy = .reloadIgnoringLocalAndRemoteCacheData
        return request
    }

    private func contentsURL(for path: String) -> URL? {
        let encodedPath = path
            .split(separator: "/")
            .map { $0.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? String($0) }
            .joined(separator: "/")
        return URL(string: "https://api.github.com/repos/\(Self.owner)/\(Self.repo)/contents/\(encodedPath)")
    }

    /// Full recursive file listing for the repo (Git Trees API) — used by the
    /// existing-image picker and the Gallery, neither of which is a "look up
    /// one known path" operation like everything else in this class.
    func fetchTree() async throws -> [WhmsycodeTreeEntry] {
        guard let url = URL(string: "https://api.github.com/repos/\(Self.owner)/\(Self.repo)/git/trees/\(Self.branch)?recursive=1") else {
            throw WhmsycodeGitHubServiceError.requestFailed("Couldn't build the git trees URL")
        }
        let (data, response) = try await URLSession.shared.data(for: authorizedRequest(url: url))
        guard let http = response as? HTTPURLResponse, http.statusCode == 200 else {
            let message = String(data: data, encoding: .utf8) ?? "Unknown error"
            throw WhmsycodeGitHubServiceError.requestFailed("Couldn't fetch repo tree: \(message)")
        }
        struct TreeResponse: Decodable { let tree: [WhmsycodeTreeEntry] }
        return try JSONDecoder().decode(TreeResponse.self, from: data).tree
    }

    /// Same fetch as fetchFileContent, but returns raw bytes instead of
    /// decoding as UTF-8 text — needed for binary files (images), where
    /// fetchFileContent's text decode would simply fail.
    func fetchFileData(path: String) async throws -> Data {
        guard let contentsURL = contentsURL(for: path) else {
            throw WhmsycodeGitHubServiceError.requestFailed("Couldn't build a valid GitHub URL for path: \(path)")
        }
        let (data, response) = try await URLSession.shared.data(for: authorizedRequest(url: contentsURL))
        guard let http = response as? HTTPURLResponse, http.statusCode == 200,
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let base64Content = (json["content"] as? String)?.replacingOccurrences(of: "\n", with: ""),
              let decoded = Data(base64Encoded: base64Content) else {
            let message = String(data: data, encoding: .utf8) ?? "Unknown error"
            throw WhmsycodeGitHubServiceError.requestFailed("Couldn't fetch content for path \(path): \(message)")
        }
        return decoded
    }

    /// Reads a text file's current content straight from the repo (main branch).
    func fetchFileContent(path: String) async throws -> String {
        guard let contentsURL = contentsURL(for: path) else {
            throw WhmsycodeGitHubServiceError.requestFailed("Couldn't build a valid GitHub URL for path: \(path)")
        }
        let (data, response) = try await URLSession.shared.data(for: authorizedRequest(url: contentsURL))
        guard let http = response as? HTTPURLResponse, http.statusCode == 200,
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let base64Content = (json["content"] as? String)?.replacingOccurrences(of: "\n", with: ""),
              let decoded = Data(base64Encoded: base64Content),
              let text = String(data: decoded, encoding: .utf8) else {
            let message = String(data: data, encoding: .utf8) ?? "Unknown error"
            throw WhmsycodeGitHubServiceError.requestFailed("Couldn't fetch content for path \(path): \(message)")
        }
        return text
    }

    /// Commits a file to the repo at `path`. Fetches the existing file's sha
    /// first so this works for both create and update.
    func uploadFile(path: String, data: Data, commitMessage: String) async throws {
        guard let contentsURL = contentsURL(for: path) else {
            throw WhmsycodeGitHubServiceError.requestFailed("Couldn't build a valid GitHub URL for path: \(path)")
        }

        var existingSHA: String?
        if let (data, response) = try? await URLSession.shared.data(for: authorizedRequest(url: contentsURL, method: "GET")),
           let http = response as? HTTPURLResponse, http.statusCode == 200,
           let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
            existingSHA = json["sha"] as? String
        }

        var putRequest = try authorizedRequest(url: contentsURL)
        putRequest.httpMethod = "PUT"
        putRequest.setValue("application/json", forHTTPHeaderField: "Content-Type")

        var body: [String: Any] = [
            "message": commitMessage,
            "content": data.base64EncodedString(),
            "branch": Self.branch,
        ]
        if let existingSHA {
            body["sha"] = existingSHA
        }
        putRequest.httpBody = try JSONSerialization.data(withJSONObject: body)

        let (responseData, response) = try await URLSession.shared.data(for: putRequest)
        guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode) else {
            let message = String(data: responseData, encoding: .utf8) ?? "Unknown error"
            throw WhmsycodeGitHubServiceError.requestFailed("GitHub upload failed: \(message)")
        }
    }

    /// Deletes a file at `path`. A 404 (already gone) is treated as success.
    func deleteFile(path: String, commitMessage: String) async throws {
        guard let contentsURL = contentsURL(for: path) else {
            throw WhmsycodeGitHubServiceError.requestFailed("Couldn't build a valid GitHub URL for path: \(path)")
        }

        let (getData, getResponse) = try await URLSession.shared.data(for: authorizedRequest(url: contentsURL, method: "GET"))
        guard let getHTTP = getResponse as? HTTPURLResponse else {
            throw WhmsycodeGitHubServiceError.requestFailed("No response fetching sha for path: \(path)")
        }
        if getHTTP.statusCode == 404 {
            return
        }
        guard getHTTP.statusCode == 200,
              let json = try? JSONSerialization.jsonObject(with: getData) as? [String: Any],
              let sha = json["sha"] as? String else {
            let message = String(data: getData, encoding: .utf8) ?? "Unknown error"
            throw WhmsycodeGitHubServiceError.requestFailed("Couldn't fetch sha for path \(path): \(message)")
        }

        var deleteRequest = try authorizedRequest(url: contentsURL, method: "DELETE")
        deleteRequest.setValue("application/json", forHTTPHeaderField: "Content-Type")
        let body: [String: Any] = [
            "message": commitMessage,
            "sha": sha,
            "branch": Self.branch,
        ]
        deleteRequest.httpBody = try JSONSerialization.data(withJSONObject: body)

        let (responseData, response) = try await URLSession.shared.data(for: deleteRequest)
        guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode) else {
            let message = String(data: responseData, encoding: .utf8) ?? "Unknown error"
            throw WhmsycodeGitHubServiceError.requestFailed("GitHub delete failed: \(message)")
        }
    }

    // MARK: - Typed JSON convenience (apps/manifest.json, <slug>/content.json)

    func fetchManifest() async throws -> [WhmsycodeManifestEntry] {
        let text = try await fetchFileContent(path: "apps/manifest.json")
        guard let data = text.data(using: .utf8) else { return [] }
        return try JSONDecoder().decode([WhmsycodeManifestEntry].self, from: data)
    }

    func saveManifest(_ entries: [WhmsycodeManifestEntry], commitMessage: String) async throws {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        let data = try encoder.encode(entries)
        try await uploadFile(path: "apps/manifest.json", data: data, commitMessage: commitMessage)
    }

    func fetchAppContent(slug: String) async throws -> WhmsycodeAppContent {
        let text = try await fetchFileContent(path: "\(slug)/content.json")
        guard let data = text.data(using: .utf8) else {
            throw WhmsycodeGitHubServiceError.requestFailed("Empty content.json for \(slug)")
        }
        return try JSONDecoder().decode(WhmsycodeAppContent.self, from: data)
    }

    func saveAppContent(_ content: WhmsycodeAppContent, slug: String, commitMessage: String) async throws {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        let data = try encoder.encode(content)
        try await uploadFile(path: "\(slug)/content.json", data: data, commitMessage: commitMessage)
    }

    /// The app's standalone privacy page data at `<slug>/privacy/content.json`.
    func fetchAppPrivacy(slug: String) async throws -> WhmsycodePrivacyContent {
        let text = try await fetchFileContent(path: "\(slug)/privacy/content.json")
        guard let data = text.data(using: .utf8) else {
            throw WhmsycodeGitHubServiceError.requestFailed("Empty privacy content.json for \(slug)")
        }
        return try JSONDecoder().decode(WhmsycodePrivacyContent.self, from: data)
    }

    func saveAppPrivacy(_ content: WhmsycodePrivacyContent, slug: String, commitMessage: String) async throws {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        let data = try encoder.encode(content)
        try await uploadFile(path: "\(slug)/privacy/content.json", data: data, commitMessage: commitMessage)
    }

    func fetchSiteSettings() async throws -> WhmsycodeSiteSettings {
        let text = try await fetchFileContent(path: "site.json")
        guard let data = text.data(using: .utf8) else {
            throw WhmsycodeGitHubServiceError.requestFailed("Empty site.json")
        }
        return try JSONDecoder().decode(WhmsycodeSiteSettings.self, from: data)
    }

    func saveSiteSettings(_ settings: WhmsycodeSiteSettings, commitMessage: String) async throws {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        let data = try encoder.encode(settings)
        try await uploadFile(path: "site.json", data: data, commitMessage: commitMessage)
    }

    // MARK: - og:image meta tag patching

    /// Social-media crawlers read `<meta property="og:image">` straight from
    /// the static HTML and never run `content.js` — so unlike every other
    /// field, a changed OG image has to be patched directly into the page's
    /// HTML source, not just written into content.json/site.json.
    func updateOgImageMetaTag(path: String, absoluteImageURL: String, commitMessage: String) async throws {
        let html = try await fetchFileContent(path: path)
        guard let regex = try? NSRegularExpression(pattern: #"<meta property="og:image" content="[^"]*">"#) else {
            throw WhmsycodeGitHubServiceError.requestFailed("Invalid og:image regex")
        }
        let fullRange = NSRange(html.startIndex..., in: html)
        guard let match = regex.firstMatch(in: html, range: fullRange), let matchRange = Range(match.range, in: html) else {
            throw WhmsycodeGitHubServiceError.requestFailed("Couldn't find an og:image meta tag in \(path)")
        }
        let replacement = "<meta property=\"og:image\" content=\"\(absoluteImageURL)\">"
        let updatedHTML = html.replacingCharacters(in: matchRange, with: replacement)
        try await uploadFile(path: path, data: Data(updatedHTML.utf8), commitMessage: commitMessage)
    }

    // MARK: - sitemap.xml maintenance

    /// Adds a `<url>` entry for a newly created app page — sitemap.xml is a
    /// static file the site never regenerates on its own. No-ops if an
    /// entry for this slug is already present.
    func addSitemapEntry(slug: String) async throws {
        var xml = try await fetchFileContent(path: "sitemap.xml")
        let loc = "https://whmsycode.com/\(slug)"
        guard !xml.contains("<loc>\(loc)</loc>") else { return }
        guard let range = xml.range(of: "</urlset>") else {
            throw WhmsycodeGitHubServiceError.requestFailed("Couldn't find </urlset> in sitemap.xml")
        }
        let formatter = DateFormatter()
        formatter.dateFormat = "yyyy-MM-dd"
        formatter.timeZone = TimeZone(identifier: "UTC")
        let today = formatter.string(from: Date())
        // 0.8, not 1.0 — the homepage keeps the top priority; app pages are
        // secondary content underneath it.
        let entry = "  <url>\n    <loc>\(loc)</loc>\n    <lastmod>\(today)</lastmod>\n    <priority>0.8</priority>\n  </url>\n"
        xml.insert(contentsOf: entry, at: range.lowerBound)
        try await uploadFile(path: "sitemap.xml", data: Data(xml.utf8), commitMessage: "Add \(slug) to sitemap.xml")
    }

    /// Removes a deleted app's `<url>` entry. Silently does nothing if no
    /// matching entry is found (already removed, hand-edited sitemap, etc.)
    /// — a missing sitemap entry is a discoverability nit, not something
    /// that should ever block the rest of a delete.
    func removeSitemapEntry(slug: String) async throws {
        var xml = try await fetchFileContent(path: "sitemap.xml")
        let loc = "https://whmsycode.com/\(slug)"
        let pattern = #"\s*<url>\s*<loc>\#(NSRegularExpression.escapedPattern(for: loc))</loc>\s*</url>"#
        guard let regex = try? NSRegularExpression(pattern: pattern) else { return }
        let fullRange = NSRange(xml.startIndex..., in: xml)
        guard let match = regex.firstMatch(in: xml, range: fullRange), let matchRange = Range(match.range, in: xml) else { return }
        xml.removeSubrange(matchRange)
        try await uploadFile(path: "sitemap.xml", data: Data(xml.utf8), commitMessage: "Remove \(slug) from sitemap.xml")
    }
}
