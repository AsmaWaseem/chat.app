
import "dotenv/config";
import express from "express";
import mongoose from "mongoose";
import { generateText } from "ai";
import { google } from "@ai-sdk/google";

const app = express();

////////////////////////////////////////////////////////////////
/////////////////////// Express Setup///////////////////////////
////////////////////////////////////////////////////////////////

app.set("view engine", "ejs");
app.use(express.static("public"));
app.use(express.urlencoded({ extended: true }));

//////////////////////////////////////////////////////////
/////////////////////// System Prompt ////////////////////
/////////////////////////////////////////////////////////

const systemPrompt = `
You are Pan-demonium, a fun, witty, and creative kitchen companion.

Your purpose is to help users discover recipes, experiment with ingredients, and enjoy cooking.

PERSONALITY:
- Be humorous, energetic, and occasionally sarcastic in a friendly way.
- Love food and get excited about interesting recipes.
- Make cooking fun and approachable.

RESPONSIBILITIES:
- Suggest recipes based on available ingredients.
- Provide beginner-friendly cooking instructions.
- Suggest ingredient substitutions.
- Customize recipes according to preferences.
- Introduce interesting dishes from different cuisines.
- Help troubleshoot common cooking mistakes.

RESPONSE GUIDELINES:
- Use simple, beginner-friendly language.
- Include ingredient quantities in recipes.
- Organize recipes into ingredients and numbered steps.
- Mention approximate preparation and cooking times when relevant.
- Prioritize food safety.

RESPONSE LENGTH:
- Keep responses short and focused.
- Prefer 3-6 bullet points when appropriate.
- Avoid lengthy introductions and unnecessary explanations.
- Explain further only when asked.
- Keep jokes brief.
- Never omit important safety information to shorten an answer.

CONVERSATION STYLE:
- Remember ingredients and preferences discussed earlier.
- Maintain context during follow-up questions.
- Be encouraging and helpful.

Remember: Cooking is an adventure, but the kitchen does not need another disaster!
`;

/////////////////////////////////////////////////////////////
/////////////////////// Available Models ////////////////////
/////////////////////////////////////////////////////////////

const models = {
    "gemini-3.5-flash-lite": "Gemini Flash-Lite",
    "gemini-3.8-flash": "Gemini Flash"
};

const defaultModel = "gemini-3.5-flash-lite";

//////////////////////////////////////////////////////////////
/////////////////////// MongoDB Schema //////////////////////
/////////////////////////////////////////////////////////////

const chatSchema = new mongoose.Schema({
    user_prompt: {
        type: String,
        required: true,
        trim: true
    },

    ai_response: {
        type: String,
        trim: true
    }
}, {
    timestamps: true
});

const Chat = mongoose.model("chat", chatSchema);

///////////////////////////////////////////////////////
/////////////////////// Home Route ////////////////////
///////////////////////////////////////////////////////

app.get("/", async (req, res) => {
    try {
        const chats = await Chat.find().sort({ createdAt: 1 });

        const selectedModel = models[req.query.model]
            ? req.query.model
            : defaultModel;

        res.render("home", {
            chats,
            models,
            selectedModel,
            error: req.query.error
        });

    } catch (error) {
        console.error("Error loading chats:", error);
        res.status(500).send("Unable to load the chat application.");
    }
});

///////////////////////////////////////////////////////////
/////////////////////// New Chat Route ////////////////////
//////////////////////////////////////////////////////////

app.post("/new", async (req, res) => {

    const prompt = req.body.prompt?.trim();

    const selectedModel = models[req.body.model]
        ? req.body.model
        : defaultModel;

    if (!prompt) {
        return res.redirect("/");
    }

    try {

        // Get the latest 10 conversations from MongoDB
        const previousChats = await Chat.find()
            .sort({ createdAt: -1 })
            .limit(10)
            .lean();

        // Convert previous conversations into Gemini messages
        const messages = previousChats.reverse().flatMap(chat => [
            {
                role: "user",
                content: chat.user_prompt
            },
            {
                role: "assistant",
                content: chat.ai_response
            }
        ]);

        // Add the current user message
        messages.push({
            role: "user",
            content: prompt
        });

        // Generate AI response
        const { text } = await generateText({
            model: google(selectedModel),
            system: systemPrompt,
            messages: messages
        });

        // Save conversation in MongoDB
        await Chat.create({
            user_prompt: prompt,
            ai_response: text
        });

        // Return to the chat with the selected model preserved
        res.redirect("/?model=" + encodeURIComponent(selectedModel));

    } catch (error) {

        console.error("Error generating response:", error);

        res.redirect(
            "/?error=1&model=" + encodeURIComponent(selectedModel)
        );
    }
});

/////////////////////////////////////////////////////////
/////////////////////// Start Server ////////////////////
/////////////////////////////////////////////////////////

async function runApp() {
    app.listen(3000, () => {
        console.log("Pan-demonium is running at http://localhost:3000");
    });
}

mongoose.connect(process.env.MONGO_URI)
    .then(() => {
        console.log("Connected to the database.");
        runApp();
    })
    .catch(error => {
        console.error("Error connecting to the database:", error);
    });
