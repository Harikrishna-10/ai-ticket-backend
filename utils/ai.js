import { GoogleGenerativeAI } from "@google/generative-ai";

const analyzeTicket = async (ticket) => {
  try {
    console.log("🤖 Initializing Gemini AI...");
    
    // Initialize with the correct model name
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({ 
      model: "gemini-3-pro-preview"
    });

    const prompt = `You are a technical support ticket analyzer. Analyze the ticket below and respond with ONLY a valid JSON object.

DO NOT include markdown code fences, backticks, or any explanatory text. Just return the raw JSON.

Required format:
{
  "summary": "One sentence summary of the issue",
  "priority": "low or medium or high",
  "helpfulNotes": "Technical explanation and suggestions for solving this issue",
  "relatedSkills": ["Skill1", "Skill2"]
}

Rules:
- priority must be exactly "low", "medium", or "high"
- relatedSkills should be an array of relevant technical skills (e.g., ["React", "JavaScript", "Node.js"])
- helpfulNotes should provide actionable technical guidance

Ticket Details:
Title: ${ticket.title}
Description: ${ticket.description}

Return only the JSON object:`;

    console.log("📤 Sending request to Gemini 2.5 Flash...");
    const result = await model.generateContent(prompt);
    const response = await result.response;
    const rawText = response.text();
    
    console.log("📥 Raw Gemini response:", rawText);

    // Clean and parse the response
    let parsed;
    try {
      // Remove markdown code fences if present
      let cleaned = rawText.trim();
      
      // Remove ```json and ``` if present
      cleaned = cleaned.replace(/^```json\s*/i, '');
      cleaned = cleaned.replace(/^```\s*/i, '');
      cleaned = cleaned.replace(/\s*```$/i, '');
      cleaned = cleaned.trim();
      
      console.log("🧹 Cleaned response:", cleaned);
      
      parsed = JSON.parse(cleaned);
      console.log("✅ Successfully parsed JSON:", parsed);
      
    } catch (parseError) {
      console.error("❌ JSON parsing failed:", parseError.message);
      console.log("📄 Failed to parse text:", rawText);
      return null;
    }

    // Validate and normalize the response
    const validatedResponse = {
      summary: parsed.summary || "No summary provided",
      priority: ["low", "medium", "high"].includes(parsed.priority?.toLowerCase()) 
        ? parsed.priority.toLowerCase() 
        : "medium",
      helpfulNotes: parsed.helpfulNotes || "No additional guidance available.",
      relatedSkills: Array.isArray(parsed.relatedSkills) && parsed.relatedSkills.length > 0
        ? parsed.relatedSkills 
        : []
    };

    console.log("✅ Validated AI response:", validatedResponse);

    // Check if we have skills
    if (validatedResponse.relatedSkills.length === 0) {
      console.log("⚠️ Warning: AI did not extract any skills from the ticket!");
    }

    return validatedResponse;

  } catch (error) {
    console.error("❌ Error in AI analysis:", error.message);
    if (error.message.includes("API key")) {
      console.error("🔑 Check your GEMINI_API_KEY in .env file");
    }
    return null;
  }
};

export default analyzeTicket;