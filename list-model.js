import { GoogleGenerativeAI } from "@google/generative-ai";
import dotenv from "dotenv";

dotenv.config();

async function listModels() {
  try {
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    
    console.log("🔍 Fetching list of available models...\n");
    
    // Try to list models
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${process.env.GEMINI_API_KEY}`
    );
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const data = await response.json();
    
    console.log("✅ Available models for your API key:\n");
    
    if (data.models && data.models.length > 0) {
      data.models.forEach((model) => {
        console.log(`📦 ${model.name}`);
        console.log(`   Display Name: ${model.displayName}`);
        console.log(`   Supported Methods: ${model.supportedGenerationMethods?.join(', ')}`);
        console.log('');
      });
    } else {
      console.log("❌ No models found for this API key!");
      console.log("\n🔑 Your API key might be:");
      console.log("   1. From a restricted region");
      console.log("   2. Not enabled for Gemini API");
      console.log("   3. Invalid or expired");
    }
    
  } catch (error) {
    console.error("❌ Error:", error.message);
    console.log("\n💡 Try creating a new API key at: https://aistudio.google.com/app/apikey");
  }
}

listModels();