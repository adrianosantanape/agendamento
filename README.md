# Agenda Fácil

Atualmente o repositório entrega um protótipo **100% estático** (HTML + Bootstrap + JavaScript) que funciona offline no navegador usando `localStorage`. Paralelamente, já existe um **blueprint completo** para evoluir o sistema com React, Node/Express, PostgreSQL, JWT, notificações e deploy moderno (ver `docs/fullstack-architecture.md`).

## Recursos

- 📅 **Área principal** (`index.html`) com formulário de solicitações e visão geral da agenda.
- 🔐 **Login do cliente** (`login.html`) autenticado por e-mail + código gerado automaticamente.
- 👤 **Dashboard do cliente** (`dashboard.html`) para visualizar, remarcar ou cancelar horários.
- 🛠 **Painel administrativo** (`admin.html`) com login dedicado, filtro, confirmação em massa e exportação CSV.
- 🗓 **Gestão de disponibilidade**: o administrador cria, libera ou remove horários e eles aparecem instantaneamente para os clientes.
- 💾 Persistência local com `localStorage`, dispensando servidores ou bancos adicionais.

## Como usar

1. Abra `index.html` no navegador e faça um agendamento. Um código é exibido após o envio.
2. Acesse `login.html`, informe o e-mail usado e o código recebido para acessar o dashboard.
3. Use `admin.html` com as credenciais padrão `admin@agendafacil.com` / `admin123` para gerenciar todas as solicitações.

> Observação: como os dados ficam no `localStorage`, eles permanecem apenas no navegador onde foram cadastrados.

## Estrutura

- `assets/css/styles.css` – Estilos globais.
- `assets/js/app.js` – Lógica compartilhada entre todas as páginas.
- Páginas HTML independentes para cada área do sistema.
- `docs/fullstack-architecture.md` – Guia detalhado para migrar o protótipo para um stack profissional (React + Tailwind + Node/Express + PostgreSQL + JWT + SendGrid).

> Para a evolução full stack, instale Node/npm e PostgreSQL (ou use Docker) e siga os passos do blueprint. O protótipo atual continua servindo como referência de UX enquanto o backend real não está rodando.

