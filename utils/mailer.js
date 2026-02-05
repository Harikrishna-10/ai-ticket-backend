import nodemailer from "nodemailer";

export const sendMail = async (to, subject, text) => {
  try {
    console.log("📧 Preparing to send email...");
    console.log("   To:", to);
    console.log("   Subject:", subject);
    console.log("   SMTP Host:", process.env.MAILTRAP_SMTP_HOST);
    console.log("   SMTP Port:", process.env.MAILTRAP_SMTP_PORT);

    // Validate environment variables
    if (!process.env.MAILTRAP_SMTP_HOST || !process.env.MAILTRAP_SMTP_USER) {
      throw new Error("Missing Mailtrap credentials in .env file");
    }

    const port = parseInt(process.env.MAILTRAP_SMTP_PORT);

    const transporter = nodemailer.createTransport({
      host: process.env.MAILTRAP_SMTP_HOST,
      port: port,
      secure: false, 
      auth: {
        user: process.env.MAILTRAP_SMTP_USER,
        pass: process.env.MAILTRAP_SMTP_PASS,
      },
      
      requireTLS: true,
      tls: {
        // Do not fail on invalid certs (Mailtrap uses self-signed)
        rejectUnauthorized: false,
        minVersion: "TLSv1.2",
      },
      debug: true, // Enable debug output
      logger: true, // Log to console
    });

    // Verify connection
    console.log("🔍 Verifying SMTP connection...");
    await transporter.verify();
    console.log("✅ SMTP connection verified");

    const mailOptions = {
      from: '"Ticketing System" <noreply@ticketing-system.com>',
      to,
      subject,
      text,
      html: `<div style="font-family: Arial, sans-serif; padding: 20px;">
        <h2 style="color: #333;">${subject}</h2>
        <div style="white-space: pre-line; color: #555;">
          ${text}
        </div>
        <hr style="margin: 20px 0; border: none; border-top: 1px solid #eee;">
        <p style="color: #999; font-size: 12px;">
          This is an automated message from the Ticketing System.
        </p>
      </div>`,
    };

    console.log("📤 Sending email...");
    const info = await transporter.sendMail(mailOptions);

    console.log("✅ Email sent successfully!");
    console.log("   Message ID:", info.messageId);
    console.log("   Response:", info.response);

    return info;
  } catch (error) {
    console.error("❌ Email sending failed!");
    console.error("   Error:", error.message);
    console.error("   Full error:", error);

    
    return null;
  }
};
