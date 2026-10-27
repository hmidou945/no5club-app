import { apiError, json, verifyCron } from "../../lib/supabase-server";
import {
  runPrivacyRetention,
  sendPolicyReminders,
} from "../../lib/retention-server";
export const runtime = "nodejs";
export const maxDuration = 300;
export async function POST(request: Request) {
  try {
    verifyCron(request);
    const body = await request.json().catch(() => ({}));
    const retention = await runPrivacyRetention(body.execute === true);
    const policy = body.execute === true ? await sendPolicyReminders() : null;
    return json({ retention, policy });
  } catch (error) {
    return apiError(error);
  }
}
