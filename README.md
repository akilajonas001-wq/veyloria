# Veyloria

Uma plataforma social de RPG por texto, com estética dark fantasy: contas reais, perfis, amizades, salas, chat em tempo real, fichas de personagem, títulos, molduras, mensagens privadas, notificações, moderação e administração global.

O projeto roda **localmente com PostgreSQL** e foi estruturado para migrar para **Supabase** sem reescrever a aplicação.

---

## Requisitos

- Node.js 20+
- PostgreSQL 14+ (testado com PostgreSQL 18)
- npm

## Instalação

```bash
# 1. Instale as dependências
npm install

# 2. Crie o arquivo de ambiente
cp .env.example .env.local
# Edite .env.local e defina ao menos:
#   DATABASE_URL, SESSION_SECRET e SEED_OWNER_PASSWORD

# 3. Crie o banco, aplique o schema e popule os dados iniciais
npm run db:setup
npm run db:migrate
npm run db:seed

# 4. Inicie o servidor de desenvolvimento
npm run dev
```

Acesse [http://localhost:3000](http://localhost:3000).

> O seed cria a conta proprietária usando `SEED_OWNER_USERNAME`, `SEED_OWNER_EMAIL` e `SEED_OWNER_PASSWORD` do `.env.local`. No ambiente local atual: usuário `Akilajjn`, e-mail `akilajonas001@gmail.com`. O dono da plataforma é o único que pode conceder cargos, banir contas e transferir a propriedade da Praça de Veyloria.

## Scripts

| Script | Descrição |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento (porta 3000) |
| `npm run build` | Build de produção |
| `npm run start` | Executa o build de produção |
| `npm run lint` | ESLint (`next/core-web-vitals` + TypeScript) |
| `npm run db:setup` | Cria o banco caso não exista |
| `npm run db:migrate` | Aplica as migrações em `db/migrations` |
| `npm run db:seed` | Cria molduras, títulos e conta proprietária + sala inicial |
| `npm run db:reset` | Recria o schema do zero (**apaga os dados**) |

## Variáveis de ambiente

| Variável | Obrigatória | Descrição |
| --- | --- | --- |
| `DATABASE_URL` | sim | String de conexão PostgreSQL. Local: `postgresql:///veyloria` |
| `DATABASE_SSL` | não | `true` para conexões SSL (Supabase) |
| `APP_URL` | sim | URL pública da aplicação, usada em links |
| `SESSION_SECRET` | sim | Segredo usado na assinatura/hash de sessões |
| `SEED_OWNER_USERNAME` | sim (seed) | Nome da conta proprietária |
| `SEED_OWNER_EMAIL` | sim (seed) | E-mail da conta proprietária |
| `SEED_OWNER_PASSWORD` | sim (seed) | Senha da conta proprietária (mín. 10 caracteres) |
| `SMTP_*` | não | Preparado para envio de e-mails em produção |

## O que está implementado

### Contas e segurança
- Cadastro, login e logout com sessões reais em cookie `httpOnly`.
- Tokens de sessão armazenados apenas como hash SHA-256; senhas com bcrypt (custo 12).
- Recuperação e redefinição de senha (em desenvolvimento o link é exibido na resposta; em produção usa SMTP).
- Rate limiting em login, cadastro, recuperação de senha e ações sensíveis.
- Validação de entrada com Zod, consultas parametrizadas (sem SQL injection) e sanitização de texto.
- Autorização sempre no servidor, por papel global, papel na sala e relação entre usuários.
- Upload de imagens com validação de magic bytes, limite de 6 MB e categorias por contexto.

### Perfis
- Avatar com enquadramento (posição e zoom), capa, nome de RPG, bio, pronomes e links.
- Molduras animadas e inventário de molduras: 8 desbloqueiam com o tempo de conta, 2 são exclusivas da equipe, 1 do fundador e 2 só por concessão do fundador.
- Títulos com fontes, cores e efeitos; até 5 equipados.
- Curtidas, comentários com respostas/curtidas, fichas públicas.
- Privacidade configurável (perfil, amizades, fichas, presença).
- Bloqueio de usuários com efeitos recíprocos.

### Amizades e mensagens
- Solicitações de amizade, aceitar/recusar, remover, bloquear/desbloquear.
- Conversas privadas 1:1 e grupos com imagem, administração de membros, transferência de propriedade, silenciamento, arquivamento e saída.
- Histórico paginado, edição/exclusão de mensagens, denúncias e anexos.

### Salas de RPG
- Salas públicas, privadas, com entrada aberta, por aprovação ou somente por convite.
- Convite por link ou por seleção de usuários; pedidos de entrada com aprovação.
- Três níveis de papel: proprietário, administração e membro.
- Chat com mensagens comuns, IC (in character), OOC e mensagens de sistema.
- Destaque de mensagens, edição/exclusão, imagens, histórico paginado e leitura.
- Favoritos, salas recentes e presença online/ausente/offline.
- Aparência da sala: capa, fundo, escurecimento e posição.
- Fichas de personagem vinculadas à sala.
- Moderação: advertências, silenciamentos, banimentos, expulsão, promoção/rebaixamento, transferência de propriedade e histórico.
- Regras aplicadas no servidor:
  - administradores só podem advertir o mesmo membro uma vez a cada 24 h;
  - banimento por administrador exige 3 advertências válidas;
  - o proprietário é isento dessas duas restrições;
  - membros silenciados podem ler, mas não escrever.

### Social e plataforma
- Busca global de usuários e salas.
- Notificações de amizade, salas, convites, mensagens, moderação e sistema.
- Presença em tempo real com heartbeat.
- Painel administrativo global: denúncias, análise de conteúdo, suspensão/banimento, papéis, encerramento de sessões e logs.
- Estados de carregamento, vazio, erro e feedback por toast em toda a interface.
- Layout responsivo para desktop, tablet e celular.

## Tempo real

O tempo real usa **Server-Sent Events (SSE)** autenticado em `GET /api/events`.

- Eventos persistidos na tabela `events`.
- O stream filtra eventos por participação em salas e conversas.
- O cliente recebe `veyloria:event` e atualiza mensagens, membros, contadores e notificações.
- A arquitetura foi mantida compatível com a troca futura para Supabase Realtime.

## Estrutura

```
db/migrations/          Schema PostgreSQL versionado
scripts/                Setup, migração, seed e reset
src/app/                Rotas Next.js (páginas e APIs)
src/components/         Componentes reutilizáveis
src/lib/                Banco, auth, permissões, eventos, uploads, validação
src/types/              Tipos compartilhados
public/uploads/         Imagens enviadas localmente (ignoradas pelo git)
```

## Migração para Supabase

O schema é compatível com PostgreSQL e não usa recursos exclusivos do Supabase.

1. Crie o projeto no Supabase e copie a string de conexão do pooler.
2. Ajuste o `.env.local`:
   ```env
   DATABASE_URL=postgresql://postgres.[ref]:[senha]@aws-0-[região].pooler.supabase.com:6543/postgres
   DATABASE_SSL=true
   ```
3. Rode `npm run db:migrate` e `npm run db:seed`.
4. Para armazenamento de imagens, substitua `src/lib/storage.ts` por uploads no Supabase Storage mantendo o contrato `uploadImage`/URL pública.
5. Opcionalmente, substitua o SSE por Supabase Realtime, mantendo os mesmos tipos de evento e o evento de navegador `veyloria:event`.
6. Em produção, configure `SMTP_*` para recuperação de senha e defina `SESSION_SECRET` forte.

## Notas de desenvolvimento

- Next.js 15 (App Router) + React 19 + TypeScript + Tailwind CSS.
- Route handlers usam `params` assíncrono (`Promise<{ id: string }>`).
- Banco em snake_case; tipos da aplicação em `src/types/index.ts`.
- Imagens locais ficam em `public/uploads/<categoria>/` e são servidas por `/uploads/...`.
- O app foi validado com `npx tsc --noEmit`, `npm run lint` e `npm run build`.
