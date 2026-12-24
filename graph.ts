import { PublicClientApplication } from "@azure/msal-browser";
import { date, status, workingUploads, type Row } from "./core.ts";
export async function login(clientId: string, tenant: string) {
  for (const id of [clientId, tenant])
    if (!/^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id))
      throw Error("Kiểm tra Tenant ID và Client ID.");
  const app = new PublicClientApplication({
    auth: {
      clientId,
      authority: "https://login.microsoftonline.com/" + tenant,
      redirectUri: location.origin + "/",
    },
    cache: { cacheLocation: "memoryStorage" },
  });
  await app.initialize();
  const scopes = ["EduRoster.ReadBasic", "EduAssignments.ReadBasic"];
  const { account } = await app.loginPopup({
    scopes,
    prompt: "select_account",
  });
  async function get(path: string) {
    let url = "https://graph.microsoft.com/v1.0/education/" + path;
    const out: any[] = [];
    let retries = 0;
    while (url) {
      if (!url.startsWith("https://graph.microsoft.com/"))
        throw Error("URL không hợp lệ");
      const token = await app.acquireTokenSilent({ account, scopes });
      const r = await fetch(url, {
        headers: { Authorization: "Bearer " + token.accessToken },
        redirect: "error",
      });
      if (r.status === 429 && retries++ < 3) {
        await new Promise((ok) =>
          setTimeout(ok, 1000 * Number(r.headers.get("Retry-After") || 5)),
        );
        continue;
      }
      if (!r.ok)
        throw Error(
          "Graph " +
            r.status +
            " • Kiểm tra quyền trường và vai trò giảng viên.",
        );
      const data = await r.json();
      out.push(...data.value);
      url = data["@odata.nextLink"];
      retries = 0;
    }
    return out;
  }
  const classes = await get("me/classes");
  return {
    classes,
    load: async (index: number, progress: (s: string) => void) => {
      const cls = classes[index],
        base = "classes/" + encodeURIComponent(cls.id) + "/",
        rows: Row[] = [];
      const members = new Map(
        (await get(base + "members")).map((m) => [m.id, m]),
      );
      const tasks = (await get(base + "assignments")).filter(
        (a) => a.status === "assigned",
      );
      for (const [i, a] of tasks.entries()) {
        progress("Đang đọc bài " + (i + 1) + " / " + tasks.length);
        const subs = await get(
          base + "assignments/" + encodeURIComponent(a.id) + "/submissions?$expand=resources",
        );
        if (!subs.length)
          throw Error("Thiếu danh sách người nhận của " + a.displayName);
        for (const s of subs) {
          const id = s.recipient?.userId,
            m = members.get(id),
            due = date(a.dueDateTime),
            sub = date(s.submittedDateTime);
          // A working submission can contain teacher-provided templates. Only
          // resources without an assignment pointer are student uploads.
          const resources =
            s.status === "working" && id
              ? Array.isArray(s.resources) && !s["resources@odata.nextLink"]
                ? s.resources
                : await get(
                  base +
                    "assignments/" +
                    encodeURIComponent(a.id) +
                    "/submissions/" +
                    encodeURIComponent(s.id) +
                    "/resources",
                )
              : [];
          const uploads = workingUploads(resources);
          rows.push({
            cls: cls.displayName,
            id: id || s.id,
            name: m?.displayName || id || "Chưa rõ người nhận",
            user: m?.userPrincipalName || m?.mail || "",
            title: a.displayName,
            aid: a.id,
            due,
            sub,
            raw: s.status || "unknown",
            evidence: uploads.count ? "Working" : undefined,
            names: uploads.names,
            uploadAt: Number.isFinite(uploads.at) ? uploads.at : undefined,
            given: date(a.assignedDateTime),
            k: !id
              ? 6
              : s.status === "returned" &&
                  s.reassignedDateTime &&
                  s.reassignedDateTime === s.returnedDateTime
                ? 5
                : status(
                    s.status || "unknown",
                    due,
                    sub,
                    date(s.unsubmittedDateTime),
                  ),
          });
        }
      }
      return rows;
    },
  };
}
