const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Carrega variáveis de um arquivo .env local, se existir (sem dependências).
// Variáveis já definidas no ambiente têm prioridade. Nunca versione o .env.
try {
  const envPath = path.join(__dirname, '.env');
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (match && process.env[match[1]] === undefined) {
        process.env[match[1]] = match[2].replace(/^["']|["']$/g, '');
      }
    }
  }
} catch { /* .env é opcional */ }

const PORT = process.env.PORT || 3002;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const OLLAMA_HOST = process.env.OLLAMA_HOST || 'localhost';
const OLLAMA_PORT = process.env.OLLAMA_PORT || 11434;
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'gemma3:12b';
const GEMINI_FALLBACK_MODEL = process.env.GEMINI_FALLBACK_MODEL || 'qwen2.5:7b';
const MAX_TEXT_LENGTH = parseInt(process.env.MAX_TEXT_LENGTH) || 10000;
const RATE_LIMIT_WINDOW_MS = parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 60000;
const RATE_LIMIT_MAX_REQUESTS = parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 60;
const CACHE_ENABLED = process.env.CACHE_ENABLED !== 'false';
const CACHE_TTL_MS = parseInt(process.env.CACHE_TTL_MS) || 3600000;
const OLLAMA_TIMEOUT_MS = parseInt(process.env.OLLAMA_TIMEOUT_MS) || 180000;
const MAX_RETRIES = parseInt(process.env.MAX_RETRIES) || 3;
const RETRY_DELAY_MS = parseInt(process.env.RETRY_DELAY_MS) || 500;
const QUESTION_BANK_PATH = path.join(__dirname, 'question_bank.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

const SEED_QUESTIONS = {
  'Distrito Federal|facil|história': [
    { enunciado: 'Em que data foi inaugurada Brasília, capital do Brasil?', alternativas: ['A) 21 de abril de 1960', 'B) 15 de novembro de 1889', 'C) 7 de setembro de 1822', 'D) 1º de janeiro de 2000', 'E) 13 de maio de 1888'], alternativa_correta: 0, explicacao: 'Brasília foi inaugurada em 21 de abril de 1960, durante o governo de Juscelino Kubitschek.', dica_inicial: 'A data está relacionada à construção de Brasília no governo JK.', conceitos: ['Distrito Federal', 'Brasília', '1960'], genero: 'história' },
    { enunciado: 'Brasília é a capital federal desde que ano?', alternativas: ['A) 1960', 'B) 1950', 'C) 1970', 'D) 1980', 'E) 1940'], alternativa_correta: 0, explicacao: 'Brasília tornou-se a capital federal em 21 de abril de 1960.', dica_inicial: 'Foi na metade do século XX.', conceitos: ['Distrito Federal', 'Brasília'], genero: 'história' }
  ],
  'Distrito Federal|facil|geografia': [
    { enunciado: 'O Distrito Federal está localizado em qual região do Brasil?', alternativas: ['A) Centro-Oeste', 'B) Sudeste', 'C) Sul', 'D) Nordeste', 'E) Norte'], alternativa_correta: 0, explicacao: 'O Distrito Federal está localizado na região Centro-Oeste, no Planalto Central.', dica_inicial: 'Pense na localização geográfica de Brasília.', conceitos: ['Distrito Federal', 'Região Centro-Oeste'], genero: 'geografia' },
    { enunciado: 'O DF não possui municípios. Como são divididas suas regiões?', alternativas: ['A) Regiões Administrativas', 'B) Bairros', 'C) Distritos', 'D) Comarcas', 'E) Províncias'], alternativa_correta: 0, explicacao: 'O Distrito Federal é dividido em Regiões Administrativas (RAs), e não em municípios.', dica_inicial: 'Qual o termo usado no lugar de "municípios" no DF?', conceitos: ['Distrito Federal', 'Regiões Administrativas'], genero: 'geografia' }
  ],
  'Distrito Federal|medio|política': [
    { enunciado: 'Quantos deputados compõem a Câmara Legislativa do Distrito Federal?', alternativas: ['A) 24', 'B) 81', 'C) 513', 'D) 12', 'E) 36'], alternativa_correta: 0, explicacao: 'A Câmara Legislativa do Distrito Federal é composta por 24 deputados distritais.', dica_inicial: 'É um número par menor que 30.', conceitos: ['Câmara Legislativa', 'DF'], genero: 'política' }
  ],
  'Distrito Federal|medio|geografia': [
    { enunciado: 'O que é a RIDE (Região Integrada de Desenvolvimento do DF)?', alternativas: ['A) Região que inclui DF e municípios de GO e MG', 'B) Região metropolitana de Brasília', 'C) Área de proteção ambiental do DF', 'D) Órgão de trânsito do DF', 'E) Secretaria de desenvolvimento do DF'], alternativa_correta: 0, explicacao: 'A RIDE, criada pela LC 94/1998, inclui o Distrito Federal e municípios de Goiás e Minas Gerais.', dica_inicial: 'Envolve mais de um estado.', conceitos: ['RIDE', 'LC 94/1998', 'DF'], genero: 'geografia' }
  ],
  'LC 840/2011 - Servidores|facil|disciplinar': [
    { enunciado: 'Qual das seguintes é uma penalidade prevista na LC 840/2011 para servidores do DF?', alternativas: ['A) Advertência', 'B) Multa', 'C) Prisão', 'D) Perda de aposentadoria', 'E) Cassação de CPF'], alternativa_correta: 0, explicacao: 'A LC 840/2011 prevê as penalidades de advertência, suspensão (até 90 dias) e demissão.', dica_inicial: 'É a mais branda das penalidades previstas.', conceitos: ['LC 840/2011', 'Penalidades'], genero: 'disciplinar' }
  ],
  'Lei Maria da Penha|facil|violência': [
    { enunciado: 'A Lei Maria da Penha (Lei 11.340/2006) define quantas formas de violência doméstica?', alternativas: ['A) 5', 'B) 3', 'C) 4', 'D) 6', 'E) 7'], alternativa_correta: 0, explicacao: 'A Lei Maria da Penha define 5 formas de violência: física, psicológica, sexual, patrimonial e moral.', dica_inicial: 'Conte com os dedos: física, psicológica, sexual...', conceitos: ['Maria da Penha', 'Violência'], genero: 'violência' }
  ],
  'SUAS - Princípios|facil|SUAS': [
    { enunciado: 'Qual unidade do SUAS é responsável pela Proteção Social Básica?', alternativas: ['A) CRAS', 'B) CREAS', 'C) INSS', 'D) CAPS', 'E) UPA'], alternativa_correta: 0, explicacao: 'O CRAS (Centro de Referência de Assistência Social) é a unidade responsável pela Proteção Social Básica do SUAS.', dica_inicial: 'A letra B é de Básica.', conceitos: ['SUAS', 'CRAS', 'Proteção Social'], genero: 'SUAS' },
    { enunciado: 'O CREAS atua em qual nível de proteção do SUAS?', alternativas: ['A) Proteção Social Especial de Média Complexidade', 'B) Proteção Social Básica', 'C) Proteção Social Especial de Alta Complexidade', 'D) Proteção Previdenciária', 'E) Proteção Universal'], alternativa_correta: 0, explicacao: 'O CREAS (Centro de Referência Especializado de Assistência Social) atua na Proteção Social Especial de Média Complexidade.', dica_inicial: 'CREAS é Especializado, para situações de violação de direitos.', conceitos: ['SUAS', 'CREAS', 'Média Complexidade'], genero: 'SUAS' }
  ],
  'SUAS - Fundamentos|facil|proteção': [
    { enunciado: 'A PNAS/2004 estabelece qual princípio como organizador da assistência social?', alternativas: ['A) Matricialidade sociofamiliar', 'B) Centralização política', 'C) Privatização dos serviços', 'D) Filantropia', 'E) Assistencialismo'], alternativa_correta: 0, explicacao: 'A PNAS/2004 adota a matricialidade sociofamiliar, colocando a família como núcleo central das ações.', dica_inicial: 'A família é o centro.', conceitos: ['PNAS/2004', 'Matricialidade'], genero: 'proteção' }
  ],
  'Programas Sociais DF|facil|benefícios': [
    { enunciado: 'Qual o valor mensal do Cartão Prato Cheio no Distrito Federal?', alternativas: ['A) R$ 250', 'B) R$ 100', 'C) R$ 500', 'D) R$ 150', 'E) R$ 50'], alternativa_correta: 0, explicacao: 'O Cartão Prato Cheio concede R$ 250 mensais para compra de alimentos, destinado a famílias inscritas no CadÚnico.', dica_inicial: 'É um valor entre 200 e 300 reais.', conceitos: ['Cartão Prato Cheio', 'Programas Sociais DF'], genero: 'benefícios' }
  ],
  'CF/88 - Princípios|facil|fundamentos': [
    { enunciado: 'Qual dos seguintes é um fundamento da República Federativa do Brasil (Art. 1º da CF/88)?', alternativas: ['A) Soberania', 'B) Livre iniciativa', 'C) Igualdade entre estados', 'D) Defesa da paz', 'E) Não intervenção'], alternativa_correta: 0, explicacao: 'São fundamentos do Art. 1º: soberania, cidadania, dignidade da pessoa humana, valores sociais do trabalho e pluralismo político.', dica_inicial: 'Lembre-se do mnemônico SOCIDIVAPLU.', conceitos: ['CF/88', 'Fundamentos', 'Art. 1º'], genero: 'fundamentos' }
  ],
  'Coesão e Reescrita|facil|coesão': [
    { enunciado: 'Qual elemento de coesão textual retoma um termo mencionado anteriormente no texto?', alternativas: ['A) Anáfora', 'B) Catáfora', 'C) Elipse', 'D) Conjunção', 'E) Preposição'], alternativa_correta: 0, explicacao: 'A anáfora retoma um termo já mencionado. A catáfora antecipa. A elipse omite.', dica_inicial: 'Ana = voltar, Cata = frente.', conceitos: ['Coesão', 'Anáfora', 'Referenciação'], genero: 'coesão' },
    { enunciado: 'Na frase "João chegou. ___ estava cansado", qual pronome preenche a lacuna mantendo a coesão referencial?', alternativas: ['A) Ele', 'B) Isso', 'C) Aquilo', 'D) Nós', 'E) Vocês'], alternativa_correta: 0, explicacao: 'O pronome "Ele" retoma "João", estabelecendo coesão referencial anafórica.', dica_inicial: 'Qual pronome se refere a João?', conceitos: ['Coesão', 'Pronomes', 'Referenciação'], genero: 'coesão' }
  ],
  'Interpretação de Textos|facil|compreensão': [
    { enunciado: 'Em um texto dissertativo-argumentativo, qual é a principal característica?', alternativas: ['A) Defesa de um ponto de vista com argumentos', 'B) Narração de uma história fictícia', 'C) Descrição detalhada de um objeto', 'D) Apresentação de instruções', 'E) Relato de fatos cronológicos'], alternativa_correta: 0, explicacao: 'O texto dissertativo-argumentativo tem como principal característica a defesa de uma tese por meio de argumentos.', dica_inicial: 'Dissertar = discutir, argumentar.', conceitos: ['Interpretação', 'Tipos textuais', 'Dissertação'], genero: 'compreensão' }
  ],
  'Gramática|facil|crase': [
    { enunciado: 'Qual das frases abaixo apresenta uso CORRETO da crase?', alternativas: ['A) Fui à praia ontem.', 'B) Fui a praia ontem.', 'C) Fui à uma praia ontem.', 'D) Fui à qualquer praia.', 'E) Fui à aquela praia.'], alternativa_correta: 0, explicacao: 'Antes de palavras femininas determinadas, ocorre a fusão "a" (preposição) + "a" (artigo) = à. "Praia" é feminina e determinada.', dica_inicial: 'Substitua por palavra masculina: se aparecer "ao", tem crase.', conceitos: ['Crase', 'Gramática'], genero: 'crase' }
  ],
  'Compras Públicas (Lei 14.133/2021)|facil|licitações': [
    { enunciado: 'Qual das seguintes NÃO é uma modalidade de licitação prevista na Lei 14.133/2021?', alternativas: ['A) Tomada de Preços', 'B) Pregão', 'C) Concorrência', 'D) Leilão', 'E) Diálogo Competitivo'], alternativa_correta: 0, explicacao: 'A Lei 14.133/2021 extinguiu as modalidades Tomada de Preços e Convite. As modalidades são: pregão, concorrência, concurso, leilão e diálogo competitivo.', dica_inicial: 'Qual modalidade foi extinta pela nova lei?', conceitos: ['Lei 14.133/2021', 'Licitações'], genero: 'licitações' }
  ],
  'Primeiros Socorros|facil|urgência': [
    { enunciado: 'Qual o número de telefone para acionar o Serviço de Atendimento Móvel de Urgência (SAMU)?', alternativas: ['A) 192', 'B) 190', 'C) 193', 'D) 191', 'E) 199'], alternativa_correta: 0, explicacao: 'O SAMU é acionado pelo número 192. O 190 é Polícia Militar, 193 é Corpo de Bombeiros.', dica_inicial: 'SAMU = 192, como "1, 2, socorro!".', conceitos: ['Primeiros Socorros', 'SAMU'], genero: 'urgência' }
  ],
  'Direitos Fundamentais|facil|direitos': [
    { enunciado: 'Qual artigo da CF/88 trata dos direitos e garantias fundamentais individuais?', alternativas: ['A) Art. 5º', 'B) Art. 1º', 'C) Art. 3º', 'D) Art. 37', 'E) Art. 2º'], alternativa_correta: 0, explicacao: 'O Art. 5º da Constituição Federal trata dos direitos e garantias fundamentais individuais e coletivos.', dica_inicial: 'É o artigo mais famoso da CF.', conceitos: ['CF/88', 'Art. 5º', 'Direitos Fundamentais'], genero: 'direitos' }
  ]
};

const FALLBACK_QUESTIONS = {
  'Coesão e Reescrita': { enunciado: 'Qual elemento de coesão textual é responsável por retomar um termo já mencionado no texto?', alternativas: ['A) Anáfora', 'B) Catáfora', 'C) Elipse', 'D) Conjunção coordenativa', 'E) Conjunção subordinativa'], alternativa_correta: 0, explicacao: 'A anáfora retoma um termo anteriormente expresso no texto, garantindo a coesão referencial.', dica_inicial: 'Lembre-se: ana = voltar, cata = frente.', conceitos: ['Coesão', 'Anáfora'], nivel_detectado: 'facil' },
  'Interpretação de Textos': { enunciado: 'Qual a diferença entre compreensão e interpretação de textos?', alternativas: ['A) Compreensão é objetiva; interpretação infere significados implícitos', 'B) Compreensão é subjetiva; interpretação é objetiva', 'C) Ambas são idênticas', 'D) Compreensão é mais difícil que interpretação', 'E) Interpretação ignora o texto'], alternativa_correta: 0, explicacao: 'Compreensão é a análise objetiva do que está no texto. Interpretação infere significados implícitos, indo além do que está escrito.', dica_inicial: 'Compreensão = entender o que está escrito. Interpretação = ler nas entrelinhas.', conceitos: ['Interpretação', 'Compreensão'], nivel_detectado: 'facil' },
  'Gramática': { enunciado: 'Em "Ela mesmo fez o bolo", a palavra "mesmo" está empregada corretamente?', alternativas: ['A) Não, o correto é "Ela mesma fez o bolo"', 'B) Sim, está correto', 'C) Não, o correto é "Ela mesmos fez o bolo"', 'D) Não, o correto é "Ela mesma fez o bolo"', 'E) Não, deveria ser "Ela próprio fez o bolo"'], alternativa_correta: 0, explicacao: '"Mesmo" quando usado como pronome substantivo concorda com o sujeito: "Ela mesma fez o bolo".', dica_inicial: 'A palavra "mesmo" concorda com o termo a que se refere.', conceitos: ['Gramática', 'Concordância'], nivel_detectado: 'facil' },
  'Distrito Federal': { enunciado: 'Qual é a capital do Brasil?', alternativas: ['A) Brasília', 'B) Rio de Janeiro', 'C) São Paulo', 'D) Cuiabá', 'E) Salvador'], alternativa_correta: 0, explicacao: 'Brasília é a capital federal do Brasil desde 21 de abril de 1960.', dica_inicial: 'Foi construída no governo JK.', conceitos: ['Distrito Federal', 'Brasília'], nivel_detectado: 'facil' },
  'default': { enunciado: 'Qual das alternativas melhor define o conceito central deste tópico?', alternativas: ['A) Definição correta do conceito', 'B) Definição parcialmente correta', 'C) Definição incorreta', 'D) Definição oposta ao conceito', 'E) Definição não relacionada'], alternativa_correta: 0, explicacao: 'A alternativa A apresenta a definição correta do conceito estudado.', dica_inicial: 'Revise os conceitos fundamentais do tópico.', conceitos: ['Conceitos Gerais'], nivel_detectado: 'facil' }
};

const SYS_PROFESSOR = `Gere questões de concurso TDAS (Técnico Administrativo).
Responda APENAS JSON válido (sem markdown, sem texto extra):
{"enunciado":"...", "alternativas":["A)...","B)...","C)...","D)...","E)..."], "alternativa_correta":0, "explicacao":"...", "dica_inicial":"...", "conceitos":["..."], "nivel_detectado":"facil|medio|dificil"}
- 5 alternativas (A-E), apenas 1 correta (índice 0-4)
- Baseie-se exclusivamente em legislação e doutrina consolidadas
- "facil"=conceito direto, "dificil"=caso complexo com pegadinha`;

const SYS_EXPLICADOR = `Explique o tópico de forma didática para concurso TDAS. Inclua: definição, exemplos práticos, mnemônicos e o que mais cai em prova. Use markdown (títulos, listas, negrito).`;

const SYS_EXEMPLOS = `Crie exemplos práticos e questões comentadas sobre o tópico para concurso TDAS. Mostre o raciocínio passo a passo. Use markdown.`;

const SYS_CHAT = `Você é tutor de concurso TDAS - Técnico Administrativo. Responda dúvidas de forma clara, didática e direta. Use markdown (títulos, listas, negrito).`;

const rateLimitMap = new Map();
const cache = new Map();
const inflightRequests = new Map();
let geminiQuotaExhausted = false;
let geminiQuotaResetTime = 0;
const questionBank = loadQuestionBank();
seedQuestionBank();
let requestId = 0;

function loadQuestionBank() {
  try {
    if (fs.existsSync(QUESTION_BANK_PATH)) {
      const data = JSON.parse(fs.readFileSync(QUESTION_BANK_PATH, 'utf8'));
      console.log(`✓ Banco de questões carregado: ${Object.keys(data).length} questões`);
      return data;
    }
  } catch (e) {
    console.error('! Erro ao carregar banco de questões:', e.message);
  }
  return {};
}

function saveQuestionBank() {
  try {
    fs.writeFileSync(QUESTION_BANK_PATH, JSON.stringify(questionBank, null, 2));
  } catch (e) {
    console.error('! Erro ao salvar banco de questões:', e.message);
  }
}

function getClientIP(req) {
  return req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket.remoteAddress || 'unknown';
}

function checkRateLimit(ip) {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);
  if (!entry || now - entry.windowStart > RATE_LIMIT_WINDOW_MS) {
    rateLimitMap.set(ip, { windowStart: now, count: 1 });
    return true;
  }
  if (entry.count >= RATE_LIMIT_MAX_REQUESTS) return false;
  entry.count++;
  return true;
}

function logRequest(rid, method, route, status, ms) {
  const ts = new Date().toISOString().slice(11, 19);
  console.log(`[${ts}] #${rid} ${method} ${route} → ${status} (${ms}ms)`);
}

function getCacheKey(prompt) {
  return crypto.createHash('sha256').update(prompt).digest('hex');
}

function getFromCache(key) {
  if (!CACHE_ENABLED) return null;
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  return entry.data;
}

function setCache(key, data) {
  if (!CACHE_ENABLED) return;
  if (cache.size >= 500) {
    const firstKey = cache.keys().next().value;
    if (firstKey) cache.delete(firstKey);
  }
  cache.set(key, { data, timestamp: Date.now() });
}

function parseJSON(text) {
  if (!text) return null;
  text = text.trim();
  try { return JSON.parse(text); } catch (e) {}

  const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (jsonMatch) {
    try { return JSON.parse(jsonMatch[1].trim()); } catch (e) {}
  }

  let depth = 0, start = -1, end = -1;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '{') { depth++; if (start === -1) start = i; }
    else if (text[i] === '}') { depth--; if (depth === 0 && start !== -1) { end = i + 1; break; } }
  }
  if (start !== -1 && end !== -1) {
    try { return JSON.parse(text.slice(start, end)); } catch (e) {}
  }

  let cleaned = text.replace(/[\n\r]/g, ' ').replace(/'/g, '"');
  cleaned = cleaned.replace(/([{,]\s*)(\w+)(\s*:)/g, '$1"$2"$3');
  cleaned = cleaned.replace(/,(\s*[}\]])/g, '$1');
  try { return JSON.parse(cleaned); } catch (e) {}

  cleaned = cleaned.replace(/`/g, '"');
  try { return JSON.parse(cleaned); } catch (e) {}

  return null;
}

async function promptOllama(messages, system, model) {
  const targetModel = model || OLLAMA_MODEL;
  const cacheBody = JSON.stringify({ model: targetModel, messages, system });

  const cached = getFromCache(getCacheKey(cacheBody));
  if (cached) return cached;

  const inflightKey = getCacheKey(cacheBody);
  if (inflightRequests.has(inflightKey)) {
    return inflightRequests.get(inflightKey);
  }

  let lastError;
  const promise = (async () => {
    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
      try {
        const body = JSON.stringify({
          model: targetModel,
          messages: system ? [{ role: 'system', content: system }, ...messages] : messages,
          stream: false,
          options: { temperature: attempt > 0 ? 0.8 : 0.7 }
        });

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), OLLAMA_TIMEOUT_MS);
        const response = await fetch(`http://${OLLAMA_HOST}:${OLLAMA_PORT}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body,
          signal: controller.signal
        });
        clearTimeout(timeout);

        if (!response.ok) throw new Error(`HTTP ${response.status} - ${response.statusText}`);
        const data = await response.json();
        const content = data.message?.content || '';
        setCache(getCacheKey(cacheBody), content);
        return content;
      } catch (err) {
        lastError = err;
        if (attempt < MAX_RETRIES - 1) {
          await new Promise(r => setTimeout(r, RETRY_DELAY_MS * Math.pow(2, attempt)));
        }
      }
    }
    throw lastError;
  })();

  inflightRequests.set(inflightKey, promise);
  try {
    return await promise;
  } finally {
    inflightRequests.delete(inflightKey);
  }
}

async function promptAI(messages, system, model) {
  const targetModel = model || OLLAMA_MODEL;
  if (GEMINI_API_KEY && targetModel.startsWith('gemini-') && !geminiQuotaExhausted) {
    try {
      if (Date.now() > geminiQuotaResetTime) geminiQuotaExhausted = false;
      console.log(`→ Gemini: ${targetModel}`);
      return await promptGemini(messages, system, targetModel);
    } catch (err) {
      console.log(`! Gemini falhou (${err.message}), usando Ollama`);
      return await promptOllama(messages, system, GEMINI_FALLBACK_MODEL);
    }
  }
  return await promptOllama(messages, system, targetModel);
}

async function promptGemini(messages, system, model) {
  if (!GEMINI_API_KEY) throw new Error('Gemini API key não configurada');

  const targetModel = model || 'gemini-2.0-flash';
  const cacheBody = JSON.stringify({ provider: 'gemini', model: targetModel, messages, system });
  const cached = getFromCache(getCacheKey(cacheBody));
  if (cached) return cached;

  const inflightKey = getCacheKey(cacheBody);
  if (inflightRequests.has(inflightKey)) {
    return inflightRequests.get(inflightKey);
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${targetModel}:generateContent?key=${GEMINI_API_KEY}`;

  const parts = messages.map(m => ({ text: m.content }));
  const body = {
    system_instruction: system ? { parts: [{ text: system }] } : undefined,
    contents: [{ role: 'user', parts }],
    generationConfig: { temperature: 0.7, maxOutputTokens: 4096 }
  };

  let lastError = new Error('Falha desconhecida no Gemini');
  const promise = (async () => {
    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 60000);
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: controller.signal
        });
        clearTimeout(timeout);

        if (!response.ok) {
          const errText = await response.text().catch(() => '');
          lastError = new Error(errText.slice(0, 200));
          if (response.status === 429) {
            const isQuota = errText.includes('quota');
            if (isQuota) {
              console.log(`! Gemini: quota excedida, desativando por 1h`);
              geminiQuotaExhausted = true;
              geminiQuotaResetTime = Date.now() + 3600000;
              throw lastError;
            }
            console.log(`! Gemini: rate limit (tentativa ${attempt + 1}/${MAX_RETRIES})`);
            continue;
          }
          throw lastError;
        }

        const data = await response.json();
        const content = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
        if (!content) { lastError = new Error('Resposta vazia do Gemini'); throw lastError; }

        setCache(getCacheKey(cacheBody), content);
        return content;
      } catch (err) {
        lastError = err;
        if (attempt < MAX_RETRIES - 1) {
          await new Promise(r => setTimeout(r, RETRY_DELAY_MS * Math.pow(2, attempt)));
        }
      }
    }
    throw lastError;
  })();

  inflightRequests.set(inflightKey, promise);
  try {
    return await promise;
  } finally {
    inflightRequests.delete(inflightKey);
  }
}

function getRequestBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try { resolve(JSON.parse(body)); }
      catch { reject(new Error('JSON inválido')); }
    });
    req.on('error', reject);
  });
}

function sendJSON(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  });
  res.end(JSON.stringify(data));
}

function getQuestionBankKey(topico, nivel, genero) {
  return `${topico.toLowerCase().trim()}|${nivel}|${(genero || '').toLowerCase().trim()}`;
}

function findSimilarQuestion(topico, nivel, genero) {
  const key = getQuestionBankKey(topico, nivel, genero);
  const pool = questionBank[key];
  if (!pool || !pool.length) return null;
  return pool[Math.floor(Math.random() * pool.length)];
}

function addToQuestionBank(topico, nivel, genero, questao) {
  const key = getQuestionBankKey(topico, nivel, genero);
  if (!questionBank[key]) questionBank[key] = [];
  if (questionBank[key].length >= 50) questionBank[key].shift();
  questionBank[key].push({ ...questao, _cachedAt: Date.now() });
  saveQuestionBank();
}

function seedQuestionBank() {
  let count = 0;
  Object.entries(SEED_QUESTIONS).forEach(([key, questoes]) => {
    const [topico, nivel, genero] = key.split('|');
    const bankKey = getQuestionBankKey(topico, nivel, genero);
    if (!questionBank[bankKey] || questionBank[bankKey].length === 0) {
      questionBank[bankKey] = questoes.map(q => ({ ...q, _cachedAt: Date.now() }));
      count += questoes.length;
    }
  });
  if (count > 0) {
    saveQuestionBank();
    console.log(`✓ Banco semeado com ${count} questões verificadas`);
  }
}

async function gerarQuestao(topico, nivel, genero, historico, model) {
  const cached = findSimilarQuestion(topico, nivel, genero);
  if (cached) return cached;

  const prompt = `Tópico: ${topico}
Nível: ${nivel}
Gênero/Subárea: ${genero || 'geral'}
Histórico do aluno: ${JSON.stringify(historico?.slice(-5) || [])}

Gere uma questão nível "${nivel}" sobre "${topico}" (subárea: ${genero || 'geral'}).`;

  for (let tentativa = 0; tentativa < 3; tentativa++) {
    const response = await promptAI([{ role: 'user', content: prompt }], SYS_PROFESSOR, model);
    const parsed = parseJSON(response);

    if (!parsed || !parsed.enunciado || !parsed.alternativas || parsed.alternativas.length !== 5) {
      continue;
    }

    if (typeof parsed.alternativa_correta !== 'number' || parsed.alternativa_correta < 0 || parsed.alternativa_correta > 4) {
      parsed.alternativa_correta = 0;
    }

    parsed.genero = genero || 'geral';
    addToQuestionBank(topico, nivel, genero, parsed);
    return parsed;
  }

  return null;
}

async function gerarExplicacao(topico, model) {
  const prompt = `Explique detalhadamente: ${topico}. Foque no que é mais importante para o concurso TDAS - Técnico Administrativo. Inclua mnemônicos e dicas de memorização quando possível.`;
  return await promptAI([{ role: 'user', content: prompt }], SYS_EXPLICADOR, model);
}

async function gerarExemplos(topico, model) {
  const prompt = `Forneça exemplos práticos e questões similares comentadas sobre: ${topico} para o concurso TDAS - Técnico Administrativo. Mostre o raciocínio para chegar na resposta.`;
  return await promptAI([{ role: 'user', content: prompt }], SYS_EXEMPLOS, model);
}

async function perguntarIA(topico, pergunta, historico, model) {
  const prompt = `Tópico de estudo: ${topico}\n\nPergunta do aluno: ${pergunta}`;
  const messages = [...(historico || []).slice(-10), { role: 'user', content: prompt }];
  return await promptAI(messages, SYS_CHAT, model);
}

const routes = {
  'POST /gerar-questao': async (req, res) => {
    const body = await getRequestBody(req);
    const result = await gerarQuestao(body.topico, body.nivel || 'medio', body.genero, body.historico, body.modelo);
    if (!result) {
      const fallback = FALLBACK_QUESTIONS[body.topico] || FALLBACK_QUESTIONS['default'];
      sendJSON(res, 200, {
        ...fallback,
        genero: body.genero || 'geral'
      });
      return;
    }
    sendJSON(res, 200, result);
  },
  'POST /verificar': async (req, res) => {
    const body = await getRequestBody(req);
    const isCorrect = body.questao?.alternativa_correta === body.resposta?.alternativa_escolhida;
    sendJSON(res, 200, {
      correto: isCorrect,
      resumo: isCorrect ? 'Resposta correta!' : 'Resposta incorreta.',
      explicacao: body.questao?.explicacao || '',
      conceitos_usados: body.questao?.conceitos || []
    });
  },
  'POST /dica': async (req, res) => {
    const body = await getRequestBody(req);
    const dicas = [
      body.questao?.dica_inicial || `Pense nos conceitos fundamentais de ${body.topico}`,
      `Reveja a definição e as principais características deste tópico`,
      `Lembre-se de como isso se aplica na prática do TDAS - Técnico Administrativo`,
      `Tente eliminar alternativas claramente erradas primeiro. Foque nos detalhes`,
      `A resposta correta está relacionada com: ${body.questao?.conceitos?.slice(0, 2).join(', ') || body.topico}`
    ];
    const dica = dicas[Math.min(body.tentativas || 0, dicas.length - 1)];
    sendJSON(res, 200, { dica, tentativa: body.tentativas || 0 });
  },
  'POST /estudo': async (req, res) => {
    const body = await getRequestBody(req);
    const explicacao = await gerarExplicacao(body.topico, body.modelo);
    sendJSON(res, 200, { explicacao });
  },
  'POST /exemplos': async (req, res) => {
    const body = await getRequestBody(req);
    const exemplos = await gerarExemplos(body.topico, body.modelo);
    sendJSON(res, 200, { exemplos });
  },
  'POST /perguntar': async (req, res) => {
    const body = await getRequestBody(req);
    const resposta = await perguntarIA(body.topico, body.pergunta, body.historico, body.modelo);
    sendJSON(res, 200, { resposta });
  },
  'POST /gerar-lote': async (req, res) => {
    const body = await getRequestBody(req);
    const qtd = Math.min(body.quantidade || 5, 20);
    const questoes = [];
    for (let i = 0; i < qtd; i++) {
      const q = await gerarQuestao(body.topico, body.nivel || 'medio', body.genero, body.historico, body.modelo);
      if (q) questoes.push(q);
    }
    sendJSON(res, 200, { questoes, total: questoes.length });
  },
  'GET /health': (req, res) => {
    sendJSON(res, 200, {
      status: 'ok',
      modelo: OLLAMA_MODEL,
      provider: GEMINI_API_KEY ? 'gemini + ollama (fallback)' : 'ollama',
      questoes_cache: Object.keys(questionBank).reduce((a, k) => a + questionBank[k].length, 0),
      cache_entries: cache.size,
      timestamp: new Date().toISOString()
    });
  }
};

const server = http.createServer(async (req, res) => {
  const rid = ++requestId;
  const start = Date.now();

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const parsedUrl = new URL(req.url, 'http://localhost');
  const routeKey = `${req.method} ${parsedUrl.pathname}`;

  if (routes[routeKey]) {
    const ip = getClientIP(req);
    if (!checkRateLimit(ip)) {
      logRequest(rid, req.method, parsedUrl.pathname, 429, Date.now() - start);
      sendJSON(res, 429, { erro: 'Muitas requisições. Aguarde um momento.' });
      return;
    }
    try {
      await routes[routeKey](req, res);
      logRequest(rid, req.method, parsedUrl.pathname, res.statusCode, Date.now() - start);
    } catch (err) {
      logRequest(rid, req.method, parsedUrl.pathname, 500, Date.now() - start);
      console.error(`[ERRO] #${rid}:`, err.message);
      sendJSON(res, 500, {
        erro: 'Erro interno do servidor',
        detalhe: err.message,
        ...(err.message.includes('connect') ? { dica: 'Verifique se o Ollama está rodando em http://' + OLLAMA_HOST + ':' + OLLAMA_PORT } : {})
      });
    }
    return;
  }

  const publicDir = path.join(__dirname, 'public');
  const requested = parsedUrl.pathname === '/' ? 'index.html' : decodeURIComponent(parsedUrl.pathname).replace(/^\/+/, '');
  let filePath = path.join(publicDir, requested);
  if (!filePath.startsWith(publicDir + path.sep)) {
    res.writeHead(403);
    res.end('Acesso negado');
    return;
  }
  const ext = path.extname(filePath);
  const mime = MIME_TYPES[ext] || 'application/octet-stream';

  fs.readFile(filePath, (err, content) => {
    if (err) {
      if (err.code === 'ENOENT') {
        fs.readFile(path.join(__dirname, 'public', 'index.html'), (err2, content2) => {
          if (err2) {
            res.writeHead(404);
            res.end('Não encontrado');
            return;
          }
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(content2);
        });
      } else {
        res.writeHead(500);
        res.end('Erro interno');
      }
      return;
    }
    res.writeHead(200, { 'Content-Type': mime });
    res.end(content);
  });
});

server.listen(PORT, () => {
  console.log('');
  console.log('╔══════════════════════════════════════╗');
  console.log('║        TDAS MASTER v2.0              ║');
  console.log('╠══════════════════════════════════════╣');
  console.log(`║  http://localhost:${PORT}${' '.repeat(22 - String(PORT).length)}║`);
  console.log(`║  IA: ${GEMINI_API_KEY ? 'Gemini (nuvem)' : 'Ollama (local)'}${' '.repeat(13)}║`);
  console.log(`║  Fallback: ${GEMINI_API_KEY ? GEMINI_FALLBACK_MODEL : '---'}${' '.repeat(18 - (GEMINI_API_KEY ? GEMINI_FALLBACK_MODEL.length : 3))}║`);
  console.log(`║  Cache: ${CACHE_ENABLED ? 'ativado' : 'desativado'}${' '.repeat(18)}║`);
  console.log(`║  Questões em banco: ${Object.keys(questionBank).reduce((a, k) => a + questionBank[k].length, 0)}${' '.repeat(8)}║`);
  console.log('╚══════════════════════════════════════╝');
});
