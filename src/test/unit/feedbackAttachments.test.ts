import { describe, it, expect, vi, beforeEach } from "vitest";

const { upload, createSignedUrl, from } = vi.hoisted(() => {
  const upload = vi.fn();
  const createSignedUrl = vi.fn();
  return { upload, createSignedUrl, from: vi.fn(() => ({ upload, createSignedUrl })) };
});
vi.mock("../../lib/supabaseClient", () => ({ supabase: { storage: { from } } }));

import {
  attachmentProblem, fmtBytes, uploadAttachments, sendFeedback,
  ATTACHMENT_BUCKET, MAX_ATTACHMENT_BYTES, ATTACHMENT_LINK_DAYS,
} from "../../api/feedbackApi";

const file = (name: string, type: string, size: number) => {
  const f = new File(["x"], name, { type });
  Object.defineProperty(f, "size", { value: size });
  return f;
};
const UID = "11111111-1111-1111-1111-111111111111";

describe("attachmentProblem", () => {
  it("accepts images, PDF, Word and Excel", () => {
    for (const t of ["image/png", "image/jpeg", "image/gif", "image/webp", "application/pdf",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"]) {
      expect(attachmentProblem(file("a", t, 1000))).toBe("");
    }
  });
  it("refuses other types, with the file name", () => {
    expect(attachmentProblem(file("run.exe", "application/x-msdownload", 10))).toContain("run.exe");
    expect(attachmentProblem(file("p.html", "text/html", 10))).not.toBe("");
    expect(attachmentProblem(file("x", "", 10))).not.toBe("");
  });
  it("refuses files over 10MB and empty files", () => {
    expect(attachmentProblem(file("big.png", "image/png", MAX_ATTACHMENT_BYTES))).toBe("");
    expect(attachmentProblem(file("big.png", "image/png", MAX_ATTACHMENT_BYTES + 1))).toContain("10MB");
    expect(attachmentProblem(file("e.png", "image/png", 0))).toContain("ריק");
  });
});

describe("fmtBytes", () => {
  it("formats KB and MB", () => {
    expect(fmtBytes(200)).toBe("1KB");
    expect(fmtBytes(250 * 1024)).toBe("250KB");
    expect(fmtBytes(3.4 * 1024 * 1024)).toBe("3.4MB");
  });
});

describe("uploadAttachments", () => {
  beforeEach(() => { upload.mockReset(); createSignedUrl.mockReset(); from.mockClear(); });

  it("uploads into the user's own folder and returns signed links", async () => {
    upload.mockResolvedValue({ data: {}, error: null });
    createSignedUrl.mockImplementation(async (p: string) => ({ data: { signedUrl: `https://s/${p}?token=t` }, error: null }));
    const res = await uploadAttachments([file("צילום.png", "image/png", 2048), file("doc.pdf", "application/pdf", 4096)], UID);
    expect(from).toHaveBeenCalledWith(ATTACHMENT_BUCKET);
    expect(upload).toHaveBeenCalledTimes(2);
    const [p1, , opts] = upload.mock.calls[0];
    expect(p1).toMatch(new RegExp(`^${UID}/\\d{4}-\\d{2}-\\d{2}/[\\w-]+\\.png$`));
    expect(upload.mock.calls[1][0]).toMatch(/\.pdf$/);
    expect(opts).toEqual({ contentType: "image/png", upsert: false });
    expect(createSignedUrl.mock.calls[0][1]).toBe(ATTACHMENT_LINK_DAYS * 86400);
    expect(res).toEqual([
      { name: "צילום.png", url: `https://s/${p1}?token=t`, size: 2048 },
      { name: "doc.pdf", url: expect.stringMatching(/\.pdf\?token=t$/), size: 4096 },
    ]);
  });

  it("never puts the original file name in the stored path", async () => {
    upload.mockResolvedValue({ data: {}, error: null });
    createSignedUrl.mockResolvedValue({ data: { signedUrl: "u" }, error: null });
    await uploadAttachments([file("../../etc/passwd.png", "image/png", 10)], UID);
    expect(upload.mock.calls[0][0]).not.toContain("..");
    expect(upload.mock.calls[0][0]).not.toContain("passwd");
  });

  it("stops with a clear message when an upload fails", async () => {
    upload.mockResolvedValue({ data: null, error: { message: "denied" } });
    await expect(uploadAttachments([file("a.png", "image/png", 10)], UID)).rejects.toThrow("a.png");
    expect(createSignedUrl).not.toHaveBeenCalled();
  });

  it("stops when the link cannot be made", async () => {
    upload.mockResolvedValue({ data: {}, error: null });
    createSignedUrl.mockResolvedValue({ data: null, error: { message: "x" } });
    await expect(uploadAttachments([file("a.png", "image/png", 10)], UID)).rejects.toThrow("קישור");
  });
});

describe("sendFeedback with attachments", () => {
  it("lists the files with links in the email", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ success: "true" }) });
    vi.stubGlobal("fetch", fetchMock);
    await sendFeedback({
      type: "bug", title: "t", description: "d",
      attachments: [{ name: "a.png", url: "https://s/a?token=1", size: 2048 }, { name: "b.pdf", url: "https://s/b?token=2", size: 3 * 1024 * 1024 }],
    });
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body["קבצים מצורפים"]).toBe("a.png (2KB): https://s/a?token=1\nb.pdf (3.0MB): https://s/b?token=2");
    vi.unstubAllGlobals();
  });
  it("adds no attachments line when there are none", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ success: "true" }) });
    vi.stubGlobal("fetch", fetchMock);
    await sendFeedback({ type: "bug", title: "t", description: "d" });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).not.toHaveProperty("קבצים מצורפים");
    vi.unstubAllGlobals();
  });
});
