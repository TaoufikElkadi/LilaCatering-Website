import { NextRequest, NextResponse } from 'next/server';
import { sendMail, OFFICE_EMAIL } from '@/lib/mailer';
import { escapeHtml, cleanLine, cleanText, isValidEmail, clientIp, rateLimit, tooManyRequests } from '@/lib/security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    if (!(await rateLimit('share:ip', clientIp(req), 3, 3600))) return tooManyRequests();
    const body = await req.json();
    const name = cleanLine(body.name, 100);
    const email = String(body.email ?? '').trim();
    const rating = Math.min(5, Math.max(1, Math.round(Number(body.rating)) || 5));
    const text = cleanText(body.text, 2000);

    if (!name || !text || !isValidEmail(email)) {
      return NextResponse.json({ error: 'missing_fields' }, { status: 400 });
    }

    const html = `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto">
        <div style="background:#1f1f1f;padding:16px;text-align:center">
          <h2 style="color:#C19A5B;margin:0;letter-spacing:2px">LILA CATERING</h2>
        </div>
        <div style="padding:24px;color:#1f1f1f">
          <h3 style="margin-top:0">Nieuwe ervaring ingestuurd via de website</h3>
          <p><strong>Naam:</strong> ${escapeHtml(name)}<br/>
             <strong>E-mail:</strong> ${escapeHtml(email)}<br/>
             <strong>Beoordeling:</strong> ${'★'.repeat(rating)}${'☆'.repeat(5 - rating)}</p>
          <p style="white-space:pre-wrap;border-left:3px solid #C19A5B;padding-left:12px">${escapeHtml(text)}</p>
          <p style="color:#8a8275;font-size:12px">Controleer en plaats deze ervaring handmatig op de site indien akkoord.</p>
        </div>
      </div>`;

    await sendMail({
      to: [OFFICE_EMAIL],
      subject: `Nieuwe ervaring van ${name} (${rating}★) — Lila Catering`,
      html,
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: 'failed' }, { status: 500 });
  }
}
