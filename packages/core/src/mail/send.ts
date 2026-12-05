/**
 * Resend でメールを 1 通送る。送信の成否だけを返し、扱い（利用者へ伝えるか伏せるか）は呼び出し側が決める。
 */
export type MailMessage = { from: string; to: string; subject: string; html: string };

export async function sendResendMail(apiKey: string | undefined, message: MailMessage): Promise<boolean> {
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(message),
    });
    if (res.ok) return true;
    console.error("Resend API error:", await res.text());
    return false;
  } catch (e) {
    console.error("Failed to send email:", e);
    return false;
  }
}
