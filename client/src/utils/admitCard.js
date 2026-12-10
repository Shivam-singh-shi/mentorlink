/**
 * Generates and downloads a crisp PNG Admit Card containing Candidate ID & Password.
 */
export function downloadAdmitCardPNG({
  candidateName = "Student",
  rollOrPhone = "—",
  examId = "—",
  examPassword = "—",
  paymentId = "—",
  examDate = "19 December 2026",
  examTime = "10:00 AM IST",
}) {
  const width = 1200;
  const height = 760;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  // Background gradient
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, "#0b0d17");
  bgGrad.addColorStop(1, "#131726");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Outer gold border
  ctx.strokeStyle = "#facc15";
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, width - 40, height - 40);

  // Top Header Strip
  const hdrGrad = ctx.createLinearGradient(22, 22, width - 22, 130);
  hdrGrad.addColorStop(0, "#facc15");
  hdrGrad.addColorStop(1, "#eab308");
  ctx.fillStyle = hdrGrad;
  ctx.fillRect(22, 22, width - 44, 112);

  ctx.fillStyle = "#09090b";
  ctx.font = "bold 34px Arial, sans-serif";
  ctx.fillText("MENTORLINK • SATYAM MENTORSHIP", 54, 72);

  ctx.font = "600 20px Arial, sans-serif";
  ctx.fillText("JEE Main 2027 Quiz Competition • Official Admit Card", 54, 108);

  // Right badge in header
  ctx.fillStyle = "#09090b";
  ctx.fillRect(width - 300, 44, 246, 56);
  ctx.fillStyle = "#4ade80";
  ctx.font = "bold 20px Arial, sans-serif";
  ctx.fillText("✓ ₹49 SEAT CONFIRMED", width - 282, 79);

  // Credentials Highlight Box
  ctx.fillStyle = "#172554";
  ctx.fillRect(54, 165, width - 108, 155);
  ctx.strokeStyle = "#60a5fa";
  ctx.lineWidth = 2;
  ctx.strokeRect(54, 165, width - 108, 155);

  ctx.fillStyle = "#93c5fd";
  ctx.font = "bold 18px Arial, sans-serif";
  ctx.fillText("OFFICIAL EXAM LOGIN CREDENTIALS", 82, 202);

  // Admit Card ID
  ctx.fillStyle = "#9ca3af";
  ctx.font = "bold 16px Arial, sans-serif";
  ctx.fillText("ADMIT CARD ID", 82, 245);
  ctx.fillStyle = "#facc15";
  ctx.font = "bold 40px Courier New, monospace";
  ctx.fillText(examId || "—", 82, 294);

  // Divider line
  ctx.strokeStyle = "rgba(255,255,255,0.18)";
  ctx.beginPath();
  ctx.moveTo(width / 2, 215);
  ctx.lineTo(width / 2, 304);
  ctx.stroke();

  // Password / PIN
  ctx.fillStyle = "#9ca3af";
  ctx.font = "bold 16px Arial, sans-serif";
  ctx.fillText("PASSWORD / PIN", width / 2 + 40, 245);
  ctx.fillStyle = "#6ee7b7";
  ctx.font = "bold 40px Courier New, monospace";
  ctx.fillText(examPassword || "—", width / 2 + 40, 294);

  // Candidate Details Card
  ctx.fillStyle = "rgba(255,255,255,0.04)";
  ctx.fillRect(54, 348, width - 108, 285);
  ctx.strokeStyle = "rgba(255,255,255,0.14)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(54, 348, width - 108, 285);

  const drawField = (label, value, x, y, valueColor = "#ffffff") => {
    ctx.fillStyle = "#9ca3af";
    ctx.font = "bold 16px Arial, sans-serif";
    ctx.fillText(label, x, y);
    ctx.fillStyle = valueColor;
    ctx.font = "bold 26px Arial, sans-serif";
    ctx.fillText(String(value || "—").slice(0, 34), x, y + 36);
  };

  drawField("CANDIDATE NAME", candidateName, 82, 396);
  drawField("REGISTERED MOBILE / ROLL NO.", rollOrPhone, width / 2 + 40, 396, "#fde047");

  drawField("EXAM DATE & TIME", `${examDate} • ${examTime}`, 82, 495, "#6ee7b7");
  drawField("PAPER FORMAT", "75 MCQs • 300 Marks • 180 Mins (+4 / −1)", width / 2 + 40, 495);

  drawField("PAYMENT REFERENCE ID", paymentId, 82, 585, "#cbd5e1");
  drawField("PORTAL LINK", "https://satyamiit.vercel.app/quiz", width / 2 + 40, 585, "#93c5fd");

  // Footer note
  ctx.fillStyle = "#9ca3af";
  ctx.font = "16px Arial, sans-serif";
  ctx.fillText(
    "Instructions: Visit https://satyamiit.vercel.app/quiz on 19 Dec at 10:00 AM IST -> 'Already Paid? Open Seat' -> Enter ID & Password.",
    54,
    685
  );
  ctx.fillStyle = "#facc15";
  ctx.font = "bold 16px Arial, sans-serif";
  ctx.fillText(
    "Top 3 Rankers Win Competition Prizes (Oswaal JEE Main 2027 Question Banks) • Tie-Breaker: [JEE Adv] Score",
    54,
    716
  );

  const link = document.createElement("a");
  const safeId = String(examId || rollOrPhone || "Seat").replace(/[^a-zA-Z0-9_-]/g, "_");
  link.download = `AdmitCard_${safeId}.png`;
  link.href = canvas.toDataURL("image/png");
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
