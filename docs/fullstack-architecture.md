# Agenda Fácil – Blueprint Full Stack

Este documento descreve a evolução do protótipo estático atual para um sistema profissional similar a Calendly, usando o stack sugerido (React + Tailwind, Node/Express, PostgreSQL, JWT, etc.). Serve como guia de implementação quando o ambiente com Node/npm/PostgreSQL estiver pronto.

---

## 1. Arquitetura Geral

```
frontend/ (React + Vite + Tailwind + Redux Toolkit + React Router)
└── Consome API REST autenticada + Webhooks de e-mail

backend/ (Node.js + Express + Prisma + PostgreSQL)
└── Serviços de agendamento, autenticação JWT, notificações via Nodemailer/SendGrid

infra/
└── docker-compose, migrações SQL, seed de dados, scripts de deploy (Render/Heroku/Vercel)
```

### Fluxo
1. Usuário acessa landing -> CTA abre fluxo de cadastro/login.
2. Backend expõe endpoints REST segurados com JWT (tokens de acesso e refresh).
3. PostgreSQL armazena usuários, horários disponíveis, agendamentos, logs, notificações.
4. E-mails automáticos para confirmação, cancelamento e recuperação de senha.
5. Admin front controla cadastros, métricas e slots disponíveis.

---

## 2. Banco de Dados (PostgreSQL)

| Tabela | Campos Principais | Observações |
| ------ | ----------------- | ----------- |
| `users` | id (uuid), role (`client`/`admin`), name, email, phone, password_hash, provider (`local/google/microsoft`), created_at | Índice único em email |
| `time_slots` | id, owner_id/admin_id, weekday, start_time, end_time, capacity, is_active | Controla disponibilidades recorrentes |
| `appointments` | id, user_id, slot_id, starts_at, ends_at, status (`pending/confirmed/cancelled`), notes, reschedule_token | FK para usuário e slot |
| `audit_logs` | id, actor_id, action, entity, payload JSONB, created_at | Rastreia operações críticas |
| `notifications` | id, appointment_id, channel (`email/push`), type (`confirmation`, `reminder`), status, sent_at | Integração com SendGrid/Nodemailer |
| `password_resets` | id, user_id, token_hash, expires_at, used_at | Usado na recuperação de senha |

Prisma ou Sequelize podem gerenciar migrations. Campos `created_at/updated_at` automáticos em todas as tabelas.

---

## 3. API REST (Express)

### Autenticação
- `POST /auth/register` – cria cliente (bcrypt, validação Zod/yup).
- `POST /auth/login` – retorna tokens (JWT curto + refresh).
- `POST /auth/refresh` – novo token de acesso.
- `POST /auth/logout` – invalida refresh (store de tokens).
- `POST /auth/forgot-password` – dispara e-mail com link.
- `POST /auth/reset-password` – troca senha usando token.
- `POST /auth/social/:provider` – OAuth Google/Microsoft (usar Passport.js ou Auth0).

### Clientes
- `GET /me` – perfil + estatísticas (requer JWT).
- `PUT /me` – atualiza dados.
- `GET /me/appointments` – lista agendas (filtros dia/semana/mês).
- `POST /appointments` – cria agendamento em slot disponível.
- `PATCH /appointments/:id` – reagenda/cancela (policy check).
- `GET /appointments/:id/history` – histórico + logs.

### Admin
- `GET /admin/dashboard` – métricas agregadas (total por status, horários mais populares, cancelamentos).
- `GET /admin/appointments` – filtros por data/cliente/status, paginação.
- `POST /admin/appointments` – força criação manual.
- `PATCH /admin/appointments/:id` – confirmar/cancelar.
- `DELETE /admin/appointments/:id` – remover (soft delete + audit log).
- `GET /admin/users` – gestão de clientes.
- `PATCH /admin/users/:id` – editar dados/status.
- `POST /admin/slots` / `PATCH /admin/slots/:id` – gerencia disponibilidade.
- `GET /admin/logs` – consulta audit trail (paginado).

### Segurança
- Middleware global de rate limiting (ex: `express-rate-limit`).
- Sanitização e validação com Zod/Joi.
- CORS granular.
- Helmet para headers.
- Logs estruturados com pino/winston + correlação (request-id).

---

## 4. Frontend (React + Tailwind + Vite)

### Estrutura
```
frontend/
├── src/
│   ├── main.jsx
│   ├── App.jsx
│   ├── routes/ (React Router)
│   ├── pages/
│   │   ├── Landing.jsx
│   │   ├── Auth/
│   │   ├── Dashboard/
│   │   └── Admin/
│   ├── components/ (UI reutilizável)
│   ├── store/ (Redux Toolkit slices: auth, appointments, slots)
│   ├── services/api.js (Axios + interceptors JWT)
│   ├── hooks/ (useAuth, useBreakpoint)
│   └── utils/date.js (date-fns)
├── tailwind.config.js
└── postcss.config.js
```

### Funcionalidades UI
- Landing page com CTA, prova social e formulário rápido.
- Fluxo auth (login/register/forgot) com feedback e validação.
- Dashboard cliente com tabs (dia/semana/mês) e drag/reschedule.
- Histórico + notificações.
- Painel admin com tabelas filtráveis (TanStack Table) e gráficos (Recharts).
- Toasts e loadings padronizados (Chakra UI ou Radix + custom components).

---

## 5. Notificações e E-mails
- Abstração `NotificationService` com drivers (SendGrid, Nodemailer).
- Templates (MJML/Handlebars) para confirmação, lembrete, cancelamento, reset senha.
- Webhook endpoint opcional para notificações push (OneSignal/Firebase) com tokens armazenados em `devices` table.

---

## 6. Testes e Qualidade
- Backend: Jest + Supertest para rotas; cobertura mínima 70%.
- Frontend: Vitest + Testing Library.
- Integração: Postman/Newman collection ou Pact.
- CI básico (GitHub Actions) para lint, testes e build.

---

## 7. Deploy sugerido
- **Frontend**: Vercel (`npm run build`, `dist/`).
- **Backend**: Render/Heroku com Dockerfile; variáveis `DATABASE_URL`, `JWT_SECRET`, `SENDGRID_API_KEY`.
- **Banco**: Render PostgreSQL, Neon ou Supabase.
- **Infra**: opcional docker-compose local com serviços (api, db, mailhog).

---

## 8. Próximos passos no repositório
1. Instalar Node 18+, npm e PostgreSQL (ou usar Docker).
2. Rodar `npm create vite@latest frontend -- --template react` e `npm init -y` em `backend/`.
3. Adicionar Tailwind, Redux Toolkit, React Router no frontend.
4. Configurar Express + Prisma + auth no backend seguindo as rotas acima.
5. Implementar integrações de e-mail e notificações.
6. Completar README principal com instruções atualizadas.

Assim que o ambiente estiver pronto, este blueprint serve como backlog detalhado para desenvolver o sistema completo alinhado às referências (Calendly/AgendaPro/Setmore).

