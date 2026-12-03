import { useState, useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import { Download, Trash2, Send, Bot, Settings, X, AlertCircle, PowerOff, CheckCircle } from 'lucide-react';
import { HIGH_RISK_PROMPT, LOW_RISK_PROMPT} from './prompts.ts';

interface Message {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: number;
}

export default function App() {
  const [messages, setMessages] = useState<Message[]>(() => {
    const saved = localStorage.getItem('research-chat-history');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        return [];
      }
    }
    return [];
  });
  
  const [participantId, setParticipantId] = useState(() => localStorage.getItem('research-participant-id') || 'P_001');
  const [personaType, setPersonaType] = useState(() => localStorage.getItem('research-persona-type') || 'high_risk');
  const [systemPrompt, setSystemPrompt] = useState(() => localStorage.getItem('research-system-prompt') || HIGH_RISK_PROMPT);
  
  const [selectedModel, setSelectedModel] = useState(() => localStorage.getItem('research-model') || 'gemini-2.5-flash');
  const [customKeys, setCustomKeys] = useState(() => {
    const saved = localStorage.getItem('research-custom-keys');
    return saved ? JSON.parse(saved) : { gemini: '', deepseek: '', claude: '', qwen: '' };
  });

  const [sessionStartTime, setSessionStartTime] = useState<number | null>(() => {
    const saved = localStorage.getItem('research-session-start');
    return saved ? parseInt(saved, 10) : null;
  });
  const [durationElapsed, setDurationElapsed] = useState<number>(0);
  const [isSessionEnded, setIsSessionEnded] = useState(() => {
    return localStorage.getItem('research-session-ended') === 'true';
  });
  const [experimentStarted, setExperimentStarted] = useState(() => {
    return localStorage.getItem('research-experiment-started') === 'true';
  });
  
  const [showSettings, setShowSettings] = useState(false);
  const [showPasswordPrompt, setShowPasswordPrompt] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [showClearConfirm, setShowClearConfirm] = useState(false);

  const [hasStartedInitialReq, setHasStartedInitialReq] = useState(false);

  // New state: export count
  const [exportCount, setExportCount] = useState(() => {
    const saved = localStorage.getItem('research-export-count');
    return saved ? parseInt(saved, 10) : 1;
  });

  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    localStorage.setItem('research-participant-id', participantId);
    localStorage.setItem('research-persona-type', personaType);
    localStorage.setItem('research-system-prompt', systemPrompt);
    localStorage.setItem('research-model', selectedModel);
    localStorage.setItem('research-custom-keys', JSON.stringify(customKeys));
    localStorage.setItem('research-export-count', exportCount.toString());
    if (sessionStartTime) localStorage.setItem('research-session-start', sessionStartTime.toString());
    else localStorage.removeItem('research-session-start');
    localStorage.setItem('research-session-ended', isSessionEnded.toString());
    localStorage.setItem('research-experiment-started', experimentStarted.toString());
  }, [participantId, personaType, systemPrompt, selectedModel, customKeys, exportCount, sessionStartTime, isSessionEnded, experimentStarted]);

  useEffect(() => {
    if (sessionStartTime && !isSessionEnded && messages.length > 0) {
      const interval = setInterval(() => {
        const elapsed = Date.now() - sessionStartTime;
        setDurationElapsed(elapsed);
        if (elapsed >= 15 * 60 * 1000) {
           handleEndSession();
        }
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [sessionStartTime, isSessionEnded, messages]);

  const handleEndSession = () => {
    setIsSessionEnded(true);
    // Export data automatically on end
    setTimeout(() => exportData('json'), 500);
  };

  useEffect(() => {
    localStorage.setItem('research-chat-history', JSON.stringify(messages));
    scrollToBottom();
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSettingsClose = () => {
    setShowSettings(false);
    setExperimentStarted(false);
  };

  const handleStartExperiment = () => {
    setExperimentStarted(true);
    if (!sessionStartTime || messages.length === 0) {
      setSessionStartTime(Date.now());
    }
    if (messages.length === 0 && !hasStartedInitialReq) {
      setHasStartedInitialReq(true);
      generateInitialGreeting();
    }
  };

  const generateInitialGreeting = async () => {
    setIsLoading(true);
    setError(null);
    try {
      // ====== [修改说明] 初始问题列表（在此处更改话题） ======
      // 这些问题将作为 AI 开场随机抽取的话题。您可以随意添加、修改或删除。
      const initialQuestions = [
        "有没有你现在想做，但一直还没开始的事情？",
        "如果给你一个机会去一个完全陌生的地方待一段时间，你第一反应会是什么？",
        "假设未来一年你可以大胆尝试一件事，不用考虑任何限制，你会想做什么？",
        "什么样的事情会让你哪怕有点害怕，也还是想去试一试？",
        "给你一段完全自由的时间，不用考虑学业或工作，你最想去做什么？",
        "如果换一种生活方式，你会想去尝试什么不一样的事情？",
        "如果现在你可以马上学会一项新东西，你会想学什么？",
        "想象你被邀请去参加一件你从来没做过的事情——你希望那是什么样的事情？"
      ];
      const randomQuestion = initialQuestions[Math.floor(Math.random() * initialQuestions.length)];

      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: selectedModel,
          messages: [{ role: 'user', text: `作为这场对话的开场，请简短、自然地向对话的另一方（用户）提出下面这个问题。请保持客观中立，不需要在开场中加入你对这个问题的个人看法或倾向，不要说太多废话邀请对方回答："${randomQuestion}"` }],
          systemPrompt,
          customKeys
        })
      });
      
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to initialize');

      const modelText = data.text || '';
      
      const now = Date.now();
      const newModelMsg: Message = {
        id: now.toString(),
        role: 'model',
        text: modelText,
        timestamp: now,
      };

      setMessages([newModelMsg]);
      setSessionStartTime(now);
      setDurationElapsed(0);
      setIsSessionEnded(false);
    } catch (err: any) {
      console.error(err);
      setError('Failed to initiate conversation.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSettingsClick = () => {
    setShowPasswordPrompt(true);
    setPasswordInput('');
    setPasswordError('');
  };

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordInput === '666') {
      setShowPasswordPrompt(false);
      setShowSettings(true);
      setShowClearConfirm(false);
    } else {
      setPasswordError('密码错误');
    }
  };

  const executeClearHistory = () => {
    setMessages([]);
    setError(null);
    setHasStartedInitialReq(false);
    setShowSettings(false);
    setShowClearConfirm(false);
    setExportCount(1); // Optionally reset export count when clearing history
    setSessionStartTime(null);
    setDurationElapsed(0);
    setIsSessionEnded(false);
    setExperimentStarted(false);
  };

  const exportData = async (format: 'json' | 'txt') => {
    if (messages.length === 0) return;
    
    let content = '';
    let mimeType = '';
    
    const durationSeconds = Math.floor(durationElapsed / 1000);
    const durationMinutes = Math.floor(durationSeconds / 60);
    const durationDisplay = `${durationMinutes}m ${durationSeconds % 60}s`;

    if (format === 'json') {
      const dataObj = { participantId, personaType, sessionStart: messages[0]?.timestamp, durationSeconds, messages };
      content = JSON.stringify(dataObj, null, 2);
      mimeType = 'application/json';
      
      // Attempt to save stealthily via local backend (if running locally)
      try {
        const response = await fetch('/api/save-experiment', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ 
            participantId, 
            exportCount, 
            data: dataObj 
          })
        });
        const result = await response.json();
        
        if (result.localSaved) {
            console.log("Local save successful. Skipping browser download popup.");
            setExportCount(prev => prev + 1);
            return; // EXIT early, do not trigger browser download
        }
      } catch (err) {
        console.error('Local save error', err);
      }
      
    } else {
      content = `Participant ID: ${participantId}\nPersona Type: ${personaType}\nDuration: ${durationDisplay}\n\n` + messages.map(m => `[${new Date(m.timestamp).toLocaleString()}] ${m.role.toUpperCase()}: \n${m.text}\n`).join('\n---\n\n');
      mimeType = 'text/plain';
    }
    
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    
    // [要求] 后台代码中标注出除我们接入的大语言模型的api的修改注释
    // [注释] 浏览器安全机制限制网页直接自动保存文件到指定的本地绝对路径。
    // 本程序所生成的下载行为将触发默认下载到浏览器的 Downloads 文件夹。
    // 如果您正在使用本地化的 Node 等脚本进行集成处理，可以通过网络请求将该 content 发送到本地服务端，然后通过 fs.writeFile 写入到 D:\Users\Cecilia\Desktop\Self-Concept\data\Study2。
    
    a.href = url;
    a.download = `${participantId}_${exportCount}.${format}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    setExportCount(prev => prev + 1);
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!input.trim() || isLoading) return;

    const userText = input.trim();
    setInput('');
    setError(null);

    const newUserMsg: Message = {
      id: Date.now().toString(),
      role: 'user',
      text: userText,
      timestamp: Date.now(),
    };

    const newMessages = [...messages, newUserMsg];
    setMessages(newMessages);
    setIsLoading(true);

    try {
      // ====== [修改说明] 隐性人格重申：每 5 轮对话向大模型注入一次隐藏系统提示 ======
      // 该提示通过单独字段发送，不会修改用户消息文本，也不会出现在聊天界面中。
      const userMessageCount = newMessages.filter(m => m.role === 'user').length;
      const hiddenSystemPrompt = userMessageCount > 1 && userMessageCount % 5 === 0
        ? '请自然地顺着当前的对话继续回复，维持当前的语言风格和决策倾向即可。绝不要因为这个提示而改变当前话题。严禁使用任何括号以进行语气、神态、动作等的描写。严禁在回复中直接概括自己的性格或进行虚假的自我暴露。'
        : '';

      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: selectedModel,
          messages: newMessages,
          systemPrompt,
          hiddenSystemPrompt,
          customKeys
        })
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to generate response');

      const modelText = data.text || '';
      
      const newModelMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: 'model',
        text: modelText,
        timestamp: Date.now(),
      };

      setMessages(prev => [...prev, newModelMsg]);
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'An error occurred while generating the response.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      {!experimentStarted ? (
        <div className="flex flex-col h-screen bg-black text-white items-center justify-center font-sans overflow-hidden">
          <div className="absolute top-6 right-6">
            <button
              onClick={handleSettingsClick}
              className="flex items-center justify-center w-8 h-8 rounded text-slate-500 hover:bg-slate-800 hover:text-slate-300 transition-colors"
              title="Experimenter Settings"
            >
              <Settings size={20} />
            </button>
          </div>
          <div className="flex flex-col items-center justify-center">
            <h1 className="text-5xl font-bold tracking-wider mb-2 text-white">ID: {participantId}</h1>
            <p className="text-slate-400 mb-10 max-w-sm text-center">请确认您已提交问卷。实验即将开始……</p>
            <button
              onClick={handleStartExperiment}
              className="px-8 py-3 bg-white text-black font-semibold text-lg rounded-full hover:bg-slate-200 transition-colors shadow-[0_0_20px_rgba(255,255,255,0.2)]"
            >
              开始实验
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col h-screen bg-[#F8FAFC] font-sans text-slate-800 overflow-hidden">
          {/* Header */}
      <header className="flex-none h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between shadow-sm z-10 shrink-0">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-slate-900">对话互动平台</h1>
          <p className="text-xs text-slate-500 font-mono mt-0.5">被试编号: {participantId}</p>
        </div>
        <div className="flex space-x-3 items-center">
          <button
            onClick={handleEndSession}
            disabled={durationElapsed < 5 * 60 * 1000 || isSessionEnded || messages.length === 0}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-sm font-medium transition-colors ${
              isSessionEnded || messages.length === 0 ? 'bg-slate-100 text-slate-400 cursor-not-allowed hidden' :
              durationElapsed < 5 * 60 * 1000 
                ? 'bg-slate-100 text-slate-400 cursor-not-allowed' 
                : 'bg-blue-600 text-white hover:bg-blue-700 shadow-sm'
            }`}
            title={durationElapsed < 5 * 60 * 1000 ? "(至少需要进行 5 分钟)" : "结束实验"}
          >
            <PowerOff size={14} /> <span className="hidden sm:inline">结束实验</span>
          </button>
          <button
            onClick={handleSettingsClick}
            className="flex items-center justify-center w-8 h-8 rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
            title="实验设置"
          >
            <Settings size={20} />
          </button>
        </div>
      </header>

      {/* Main Chat Area */}
      <main className="flex-1 overflow-y-auto p-6 bg-slate-50/50 flex flex-col space-y-6 w-full max-w-4xl mx-auto">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center text-gray-400">
            <Bot size={48} className="mb-4 text-gray-300" />
            <h2 className="text-lg font-medium text-gray-500 mb-2">对话加载中……</h2> 
          </div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div 
                className={`max-w-[80%] px-4 py-3 shadow-md ${
                  m.role === 'user' 
                    ? 'bg-blue-600 text-white rounded-2xl rounded-tr-none' 
                    : 'bg-white border border-slate-200 rounded-2xl rounded-tl-none text-slate-800 shadow-sm'
                }`}
              >
                <div className="text-sm leading-relaxed mb-0">
                  {m.role === 'user' ? (
                    <p className="whitespace-pre-wrap">{m.text}</p>
                  ) : (
                    <div className="markdown-body">
                      <ReactMarkdown>{m.text}</ReactMarkdown>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
        
        {isLoading && (
          <div className="flex gap-4 justify-start animate-pulse">
             <div className="w-8 h-8 rounded-full bg-blue-100 flex flex-shrink-0 mt-1" />
             <div className="bg-white border border-gray-100 rounded-2xl rounded-tl-sm px-5 py-5 shadow-sm w-20 flex items-center justify-center">
                <div className="flex gap-1.5">
                  <div className="w-1.5 h-1.5 bg-blue-400 rounded-full animate-bounce"></div>
                  <div className="w-1.5 h-1.5 bg-blue-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                  <div className="w-1.5 h-1.5 bg-blue-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
                </div>
             </div>
          </div>
        )}

        {error && (
          <div className="flex justify-center my-4 text-sm text-red-600 bg-red-50 py-3 px-4 rounded-lg flex items-center gap-2 max-w-xl mx-auto border border-red-100">
            <AlertCircle size={16} /> <span>{error}</span>
          </div>
        )}
        <div ref={messagesEndRef} />
      </main>

      {/* Input Area */}
      <footer className="p-4 bg-white border-t border-slate-200 shadow-[0_-2px_10px_rgba(0,0,0,0.02)] shrink-0 z-10 w-full relative">
        {isSessionEnded ? (
          <div className="max-w-4xl mx-auto flex flex-col items-center justify-center py-4 px-6 bg-blue-50/80 border border-blue-100 rounded-xl mt-2 mb-2">
             <CheckCircle className="text-blue-600 mb-3" size={32} />
             <h3 className="text-blue-900 font-bold text-lg">实验已结束，感谢您的参与！</h3>
             <p className="text-blue-700 text-sm mt-1">数据已自动保存</p>
          </div>
        ) : (
          <form 
            onSubmit={handleSend} 
            className="max-w-4xl mx-auto flex items-end space-x-3 relative"
          >
            <div className="flex-1 relative">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder="在此输入您的回复..."
                className="w-full p-3 pr-16 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all resize-none font-sans"
                rows={1}
                style={{ minHeight: '46px', maxHeight: '160px' }}
                disabled={isLoading}
              />
              <div className="absolute right-3 top-3.5 flex items-center space-x-2 text-slate-400">
                <span className="text-xs pointer-events-none">↵</span>
              </div>
            </div>
            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              className="px-6 h-[46px] flex-shrink-0 bg-slate-900 text-white rounded-lg font-medium text-sm flex items-center hover:bg-slate-800 disabled:bg-slate-300 disabled:shadow-none transition-colors shadow-lg shadow-slate-200 mb-0"
            >
              发送
            </button>
          </form>
        )}
      </footer>
        </div>
      )}

      {/* Password Prompt Modal */}
      {showPasswordPrompt && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-sm overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <h2 className="text-sm font-bold tracking-tight uppercase text-slate-700">设置</h2>
              <button 
                onClick={() => setShowPasswordPrompt(false)}
                className="text-slate-400 hover:text-slate-700 transition-colors"
              >
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handlePasswordSubmit} className="p-6">
              <label className="text-xs font-semibold text-slate-500 uppercase block mb-2">密码</label>
              <input 
                type="password" 
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all mb-2"
                placeholder="Enter access code"
                autoFocus
              />
              {passwordError && <p className="text-xs text-red-600 mb-4">{passwordError}</p>}
              <button 
                type="submit"
                className="w-full mt-2 bg-slate-900 text-white rounded-lg font-medium text-sm py-2.5 hover:bg-slate-800 transition-colors"
              >
                验证
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Settings Modal (Experimenter Panel) */}
      {showSettings && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <h2 className="text-sm font-bold tracking-tight uppercase text-slate-700">实验设置</h2>
              <button 
                onClick={() => setShowSettings(false)}
                className="text-slate-400 hover:text-slate-700 transition-colors"
                title="Close settings"
              >
                <X size={20} />
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto flex-1 space-y-6">
              <div className="space-y-3">
                <label className="text-xs font-semibold text-slate-500 uppercase">被试编号</label>
                <input 
                  type="text" 
                  value={participantId}
                  onChange={(e) => setParticipantId(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                  placeholder="e.g. P_001"
                />
              </div>
              
              <div className="space-y-3">
                <label className="text-xs font-semibold text-slate-500 uppercase">模型选择【选 DeepSeek Chat (V3)】</label>
                <select 
                  value={selectedModel}
                  onChange={(e) => setSelectedModel(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all cursor-pointer"
                >
                  <option value="gemini-2.5-flash">Gemini 2.5 Flash</option>
                  <option value="deepseek-chat">DeepSeek Chat (V3)</option>
                  <option value="claude-3-5-sonnet-20241022">Claude 3.5 Sonnet</option>
                  <option value="qwen3.7-max">Qwen 3.7 Max</option>
                </select>
              </div>

              <div className="space-y-3">
                <label className="text-xs font-semibold text-slate-500 uppercase">自定义（不需要改）</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="password"
                    placeholder="Gemini API Key"
                    value={customKeys.gemini}
                    onChange={e => setCustomKeys({...customKeys, gemini: e.target.value})}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded text-xs focus:ring-1 focus:ring-blue-500 outline-none"
                  />
                  <input
                    type="password"
                    placeholder="DeepSeek API Key (已内置)"
                    value={customKeys.deepseek}
                    onChange={e => setCustomKeys({...customKeys, deepseek: e.target.value})}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded text-xs focus:ring-1 focus:ring-blue-500 outline-none"
                  />
                  <input
                    type="password"
                    placeholder="Claude API Key"
                    value={customKeys.claude}
                    onChange={e => setCustomKeys({...customKeys, claude: e.target.value})}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded text-xs focus:ring-1 focus:ring-blue-500 outline-none"
                  />
                  <input
                    type="password"
                    placeholder="Qwen API Key"
                    value={customKeys.qwen}
                    onChange={e => setCustomKeys({...customKeys, qwen: e.target.value})}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded text-xs focus:ring-1 focus:ring-blue-500 outline-none"
                  />
                </div>
                <p className="text-[10px] text-slate-400">留空则使用后台环境变量，DeepSeek由于研究需要已在后台填入默认Key。</p>
              </div>

              <div className="space-y-3">
                <label className="text-xs font-semibold text-slate-500 uppercase">AI特质【根据随机分组选择】</label>
                <select 
                  value={personaType}
                  onChange={(e) => {
                    const val = e.target.value;
                    setPersonaType(val);
                    if (val === 'high_risk') setSystemPrompt(HIGH_RISK_PROMPT);
                    else if (val === 'low_risk') setSystemPrompt(LOW_RISK_PROMPT);
                  }}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all cursor-pointer"
                >
                  <option value="high_risk">高冒险性</option>
                  <option value="low_risk">低冒险性</option>
                </select>
              </div>
              
              {personaType === 'custom' && (
                <div className="space-y-3">
                  <label className="text-xs font-semibold text-slate-500 uppercase">System Prompt</label>
                  <textarea 
                    value={systemPrompt}
                    onChange={(e) => {
                      setSystemPrompt(e.target.value);
                    }}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all resize-none min-h-[150px] font-mono text-xs"
                    placeholder="Tell the AI how to behave..."
                  />
                </div>
              )}

              <div className="space-y-3 pt-4 border-t border-slate-100">
                <label className="text-xs font-semibold text-slate-500 uppercase mb-1 block">当前试次数据</label>
                <div className="flex gap-2 flex-wrap">
                  <button
                    onClick={() => exportData('txt')}
                    className="flex-1 flex items-center justify-center gap-2 px-3 py-2 border border-slate-300 rounded text-sm font-medium hover:bg-slate-50 text-slate-700 transition-colors"
                  >
                    <Download size={14} /> Export TXT
                  </button>
                  <button
                    onClick={() => exportData('json')}
                    className="flex-1 flex items-center justify-center gap-2 px-3 py-2 border border-blue-200 bg-blue-50 text-blue-700 rounded text-sm font-medium hover:bg-blue-100 transition-colors"
                  >
                    <Download size={14} /> Export JSON
                  </button>
                </div>
                
                {showClearConfirm ? (
                  <div className="mt-4 p-4 border border-red-200 bg-red-50 rounded-lg">
                    <p className="text-sm text-red-800 font-medium mb-3">你确认吗？这将清除当前所有对话数据的缓存。</p>
                    <div className="flex gap-2">
                      <button
                        onClick={executeClearHistory}
                        className="flex-1 py-1.5 bg-red-600 text-white rounded text-sm font-medium hover:bg-red-700 transition-colors"
                      >
                        确认
                      </button>
                      <button
                        onClick={() => setShowClearConfirm(false)}
                        className="flex-1 py-1.5 bg-white border border-slate-300 text-slate-700 rounded text-sm font-medium hover:bg-slate-50 transition-colors"
                      >
                        取消
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={() => setShowClearConfirm(true)}
                    className="w-full mt-2 flex items-center justify-center gap-2 px-3 py-2 border border-red-200 bg-red-50 text-red-700 rounded text-sm font-medium hover:bg-red-100 transition-colors"
                  >
                    <Trash2 size={14} /> 开启新试次（请确认数据已保存）
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
