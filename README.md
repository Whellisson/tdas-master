# TDAS Master

![Screenshot](docs/screenshot.png)

Plataforma de estudo para o concurso de Técnico em Desenvolvimento e Assistência Social (TDAS) do Distrito Federal. Gera questões comentadas, explicações e dicas com IA, a partir de um banco de questões próprio que cresce com o uso.

Projeto pessoal de estudo, feito para resolver um problema real: estudar com questões no estilo da banca, com explicação do porquê de cada alternativa, sem depender de cursinho.

## O que ele faz

- Gera questão de múltipla escolha (A–E) por tópico, nível e subárea, com explicação e dicas progressivas
- Banco de questões local (`question_bank.json`): questão já gerada e validada é reaproveitada, sem gastar chamada de IA de novo
- Explicação de tópico, exemplos práticos e chat de dúvidas com tutor de IA
- Geração em lote de questões para montar um simulado rápido

## Decisões técnicas

- **Node.js puro, sem framework e sem dependências.** Servidor HTTP próprio, para entender o fundamento antes de abstrair com Express.
- **IA com plano B.** Usa o Gemini (nuvem) quando há chave configurada; se a cota acabar ou a chamada falhar, cai automaticamente para um modelo local via Ollama. Sem chave nenhuma, roda só com Ollama.
- **Cache de respostas** com TTL e **rate limit** por IP, para não estourar cota nem travar o servidor.
- **Health check** em `GET /health`, mostrando provedor ativo e tamanho do banco de questões.
- Front-end em um único `public/index.html`, sem build: abre e funciona.

## Como rodar

Pré-requisito: Node.js 18 ou mais novo. Para IA local, [Ollama](https://ollama.com) rodando com um modelo baixado (padrão: `gemma3:12b`).

```bash
# opcional: configurar a chave do Gemini
cp .env.example .env   # e preencha GEMINI_API_KEY no .env

node server.js
```

Depois abra http://localhost:3002

Sem `.env` e sem Ollama, a página e o banco de questões carregam, mas a geração por IA não responde.

## Rotas principais

| Rota | O que faz |
|---|---|
| `GET /health` | Status, provedor de IA e tamanho do banco |
| `POST /gerar-questao` | Gera ou reaproveita uma questão do banco |
| `POST /verificar` | Confere a resposta e devolve a explicação |
| `POST /dica` | Dica progressiva da questão atual |
| `POST /estudo` | Explicação didática de um tópico |
| `POST /exemplos` | Exemplos práticos e questões comentadas |
| `POST /perguntar` | Chat de dúvidas com o tutor |
| `POST /gerar-lote` | Gera várias questões de uma vez |

## Testes

```bash
npm test
```

Testes de fumaça das rotas principais, sem chamar IA externa.

## Limitações conhecidas

- O progresso do aluno não é salvo por usuário; é uma ferramenta de estudo pessoal, não um produto multiusuário.
- Questões geradas por IA podem errar: o banco local guarda as já revisadas, mas confira sempre a legislação citada.
- O front-end em arquivo único facilita rodar, mas pede componentização se o projeto crescer.

## Próximos passos

- Separar o servidor em módulos (rotas, IA, banco de questões)
- Persistir progresso e histórico por usuário
- Publicar uma demonstração com a chave de IA só no servidor

## Licença

MIT. Veja [LICENSE](LICENSE).
