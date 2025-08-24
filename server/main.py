from unittest import result
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
import requests
from bs4 import BeautifulSoup
from sentence_transformers import SentenceTransformer
import chromadb
import os
from fastapi.middleware.cors import CORSMiddleware
load_dotenv()
app = FastAPI()

client = chromadb.PersistentClient(path="./db")
collection = client.get_or_create_collection("website_content")

embedder = SentenceTransformer("all-MiniLM-L6-v2")

chat_histories = {}

OPENROUTER_API_KEY = os.getenv("OPENROUTER_API_KEY")
OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"
model=os.getenv("MODEL")

origins = ["*"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,        
    allow_credentials=True,
    allow_methods=["*"],           
    allow_headers=["*"],           
)

class URLInput(BaseModel):
    url: str
    session_id: str

class ChatInput(BaseModel):
    question: str
    session_id: str


@app.get("/")
def root():
    return {"message": "Welcome to the WebScrapeChatbot API"}

@app.post("/scrape")
def scrape_url(data: URLInput):
    response = requests.get(data.url)
    soup = BeautifulSoup(response.text, "html.parser")
    text = soup.get_text(separator=" ", strip=True)

    chunks = [text[i:i+1000] for i in range(0, len(text), 1000)]
    for i, chunk in enumerate(chunks):
        vector = embedder.encode(chunk).tolist()
        collection.add(
            documents=[chunk],
            ids=[f"{data.session_id}_{i}"],
            embeddings=[vector],
            metadatas=[{"session_id": data.session_id}]
        )
    chat_histories[data.session_id] = []
    print(chunks)
    return {"status": "success", "chunks_added": len(chunks)}


@app.post("/chat")
def chat(data: ChatInput):
    question_vec = embedder.encode(data.question).tolist()
    results = collection.query(query_embeddings=[question_vec], n_results=3)

    context = "\n".join(results["documents"][0]) if results["documents"] else ""
    history = chat_histories.get(data.session_id, [])

    messages = [
        {"role": "system", "content": "You are a helpful chatbot that answers based on the given website content. "
            "Do not use emojis. Do not use markdown headings (like ##, ###) or bold (**). "
            "Answer in plain text paragraphs and bullet points only if needed."},
        {"role": "user", "content": f"Context:\n{context}\n\nConversation so far: {history}\n\nUser: {data.question}"}
    ]

 
    headers = {
        "Authorization": f"Bearer {OPENROUTER_API_KEY}",
        "HTTP-Referer": "http://localhost:5173", 
        "X-Title": "WebScape Chatbot",
        "Content-Type": "application/json"
    }

    payload = {
        "model": model,
        "messages": messages
    }
    response = requests.post(OPENROUTER_URL, headers=headers, json=payload)
    result = response.json()

    if "error" in result:
        return {"error": result["error"], "history": history}

    try:
        answer = result["choices"][0]["message"]["content"]
    except (KeyError, IndexError):
        return {"error": "Unexpected API response", "raw": result, "history": history}

    history.append({"question": data.question, "answer": answer})
    chat_histories[data.session_id] = history

    return {"answer": answer, "history": history}


@app.get("/context/{session_id}")
def get_context(session_id: str):
    try:
        results = collection.get(where={"session_id": session_id})
        documents = results.get("documents", [])
        
        if not documents:
            return {
                "session_id": session_id,
                "context": [],
                "message": "No context found for this session."
            }
        
        return {"session_id": session_id, "context": documents}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.delete("/clear_context/{session_id}")
def clear_context(session_id: str):
    try:
        collection.delete(where={"session_id": session_id})

        chat_histories.pop(session_id, None)

        return {"status": "success", "message": f"Context and history cleared for session {session_id}"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
