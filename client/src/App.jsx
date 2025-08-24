import React, { useState, useRef, useEffect } from "react";

function App() {
  const [url, setUrl] = useState("");
  const [sessionId] = useState(() => Date.now().toString());
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [scraping, setScraping] = useState(false);
  const [context, setContext] = useState([]); 
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleScrape = async () => {
    if (!url) {
      alert("Please enter a URL");
      return;
    }

    setScraping(true);
    try {
      await fetch("http://localhost:8000/scrape", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ url, session_id: sessionId }),
      });
      setMessages((prev) => [
        ...prev,
        {
          role: "system",
          text: `Website ${url} has been processed successfully. You can now ask questions about its content.`,
        },
      ]);
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        {
          role: "system",
          text: "Error processing website. Please check the URL and try again.",
        },
      ]);
    } finally {
      setScraping(false);
    }
  };

  const handleChat = async () => {
    if (!input.trim()) return;

    setIsLoading(true);
    const userMessage = { role: "user", text: input };
    setMessages((prev) => [...prev, userMessage]);
    setInput("");

    try {
      const res = await fetch("http://localhost:8000/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ question: input, session_id: sessionId }),
      });
      const data = await res.json();

      if (data.error) {
        setMessages((prev) => [
          ...prev,
          {
            role: "system",
            text: `Error: ${data.error || "Something went wrong"}`,
          },
        ]);
      } else {
        setMessages((prev) => [...prev, { role: "bot", text: data.answer }]);
      }
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        {
          role: "system",
          text: "Network error. Please check your connection.",
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleChat();
    }
  };

  const handleClearContext = async () => {
    try {
      await fetch(`http://localhost:8000/clear_context/${sessionId}`, {
        method: "DELETE",
      });
      setContext([]);
      setMessages([
        {
          role: "system",
          text: "Context and history cleared successfully. You can scrape a new website now.",
        },
      ]);
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        { role: "system", text: "Failed to clear context." },
      ]);
    }
  };

  const currentContext = async () => {
    try {
      const ctxRes = await fetch(
        `http://localhost:8000/context/${sessionId}`
      );
      const ctxData = await ctxRes.json();
      setContext(ctxData.context || []);

      setMessages((prev) => [
        ...prev,
        {
          role: "system",
          text: `Website ${url} processed successfully. Current context:\n\n${(ctxData.context || [])
            .slice(0, 2) 
            .map((c, i) => `Chunk ${i + 1}: ${c}`)
            .join("\n\n")}`,
        },
      ]);
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        { role: "system", text: "Failed to fetch current context." },
      ]);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <header className="bg-indigo-600 text-white p-4 shadow-md">
        <div className="container mx-auto max-w-3xl flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold">WebScrapeChatbot</h1>
            <p className="text-sm opacity-80">
              Chat with any website's content
            </p>
          </div>
          <div className="flex space-x-2">
            <button
              onClick={handleClearContext}
              className="bg-red-500 hover:bg-red-600 text-white px-3 py-2 rounded-lg text-sm"
            >
              Clear Context
            </button>
            <button
              onClick={currentContext}
              className="bg-green-500 hover:bg-green-600 text-white px-3 py-2 rounded-lg text-sm"
            >
              See Current Context
            </button>
          </div>
        </div>
      </header>

      <main className="flex-grow container mx-auto max-w-3xl p-4 flex flex-col">
        <div className="bg-white rounded-lg shadow p-4 mb-6">
          <div className="flex items-center space-x-2">
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              type="url"
              placeholder="Enter website URL (e.g., https://example.com)"
              className="flex-grow border border-gray-300 rounded-lg p-3 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              disabled={scraping}
            />
            <button
              onClick={handleScrape}
              disabled={scraping || !url}
              className={`px-4 py-3 rounded-lg font-medium ${scraping
                ? "bg-gray-400 cursor-not-allowed"
                : "bg-indigo-600 hover:bg-indigo-700"
                } text-white transition-colors`}
            >
              {scraping ? "Processing..." : "Scrape"}
            </button>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow flex-grow flex flex-col overflow-hidden">
          <div className="flex-grow p-4 overflow-y-auto" style={{ maxHeight: "60vh" }}>
            {messages.length === 0 ? (
              <div className="text-center text-gray-500 py-8">
                <p>Enter a website URL and click Scrape to get started.</p>
                <p className="text-sm mt-2">Then ask questions about the website's content.</p>
              </div>
            ) : (
              messages.map((m, i) => (
                <div
                  key={i}
                  className={`mb-4 flex ${m.role === "user" ? "justify-end" : "justify-start"
                    }`}
                >
                  <div
                    className={`max-w-xs md:max-w-md lg:max-w-lg rounded-lg p-3 ${m.role === "user"
                      ? "bg-indigo-100 text-gray-800"
                      : m.role === "system"
                        ? "bg-yellow-100 text-gray-800"
                        : "bg-gray-100 text-gray-800"
                      }`}
                  >
                    <div className="font-medium capitalize mb-1 text-xs opacity-75">
                      {m.role}
                    </div>
                    <div className="text-sm">{m.text}</div>
                  </div>
                </div>
              ))
            )}
            {isLoading && (
              <div className="flex justify-start mb-4">
                <div className="bg-gray-100 text-gray-800 rounded-lg p-3 max-w-xs md:max-w-md lg:max-w-lg">
                  <div className="font-medium text-xs opacity-75 mb-1">bot</div>
                  <div className="flex space-x-2">
                    <div className="h-2 w-2 bg-gray-400 rounded-full animate-bounce"></div>
                    <div className="h-2 w-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: "0.2s" }}></div>
                    <div className="h-2 w-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: "0.4s" }}></div>
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <div className="border-t border-gray-200 p-4">
            <div className="flex items-center space-x-2">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder="Ask something about the website..."
                className="flex-grow border border-gray-300 rounded-lg p-3 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                disabled={isLoading}
              />
              <button
                onClick={handleChat}
                disabled={isLoading || !input.trim()}
                className={`px-4 py-3 rounded-lg font-medium ${isLoading || !input.trim()
                  ? "bg-gray-400 cursor-not-allowed"
                  : "bg-indigo-600 hover:bg-indigo-700"
                  } text-white transition-colors`}
              >
                Send
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export default App;
