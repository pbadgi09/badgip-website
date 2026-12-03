import SwiftUI

/// Editable list of credit lines for a project's detail page — a plain-text
/// prefix ("Logo by:"), a linked name ("Person A"), and the link it points at
/// (optional; an empty link renders the name as plain text on the site).
/// Mirrors CTAListEditor so the project editor's repeating-row editors read
/// the same.
struct CreditListEditor: View {
    @Binding var credits: [ProjectCredit]

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            ForEach($credits) { $credit in
                HStack(spacing: 8) {
                    TextField("Prefix (e.g. Logo by:)", text: $credit.prefix).textFieldStyle(.badgip)
                    TextField("Name", text: $credit.name).textFieldStyle(.badgip)
                    TextField("Link (optional)", text: $credit.href).textFieldStyle(.badgip)
                    Button {
                        credits.removeAll { $0.id == credit.id }
                    } label: {
                        Image(systemName: "trash")
                    }
                    .buttonStyle(.plain)
                    .foregroundStyle(.secondary)
                }
            }
            Button {
                credits.append(ProjectCredit())
            } label: {
                Label("Add credit", systemImage: "plus")
            }
            .buttonStyle(.badgipSecondary)
            .controlSize(.small)
        }
    }
}
