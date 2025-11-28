const Slots = {
  KEY: "agenda_facil_slots",
  get() {
    const raw = localStorage.getItem(this.KEY);
    return raw ? JSON.parse(raw) : [];
  },
  save(items) {
    localStorage.setItem(this.KEY, JSON.stringify(items));
    window.dispatchEvent(new Event("slots:updated"));
    return items;
  },
  sort(list) {
    return [...list].sort((a, b) =>
      `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)
    );
  },
  create({ date, time, label, service }) {
    const slot = {
      id: crypto.randomUUID(),
      date,
      time,
      label: label?.trim() || "",
      service: service || "consulta",
      isBooked: false,
      createdAt: new Date().toISOString(),
    };
    const data = this.get();
    data.push(slot);
    this.save(data);
    return slot;
  },
  find(id) {
    return this.get().find((slot) => slot.id === id);
  },
  reserve(id) {
    if (!id) return null;
    const data = this.get();
    const slot = data.find((item) => item.id === id);
    if (!slot) return null;
    slot.isBooked = true;
    this.save(data);
    return slot;
  },
  release(id) {
    if (!id) return;
    const data = this.get();
    const slot = data.find((item) => item.id === id);
    if (!slot) return;
    slot.isBooked = false;
    this.save(data);
  },
  delete(id) {
    const filtered = this.get().filter((slot) => slot.id !== id);
    this.save(filtered);
  },
  available(service) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return this.sort(
      this.get().filter((slot) => {
        const [year, month, day] = slot.date.split('-');
        const slotDate = new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
        const sameService = !service || slot.service === service;
        return !slot.isBooked && slotDate >= today && sameService;
      })
    );
  },
  next() {
    return this.available()[0];
  },
};

const Storage = {
  KEY: "agenda_facil_appointments",
  get() {
    const raw = localStorage.getItem(this.KEY);
    return raw ? JSON.parse(raw) : [];
  },
  save(items) {
    localStorage.setItem(this.KEY, JSON.stringify(items));
    return items;
  },
  upsert(appointment) {
    const data = this.get();
    const idx = data.findIndex((item) => item.id === appointment.id);
    if (idx >= 0) {
      data[idx] = appointment;
    } else {
      data.push(appointment);
    }
    this.save(data);
    return appointment;
  },
  delete(id) {
    const items = this.get();
    const target = items.find((item) => item.id === id);
    const filtered = items.filter((item) => item.id !== id);
    this.save(filtered);
    if (target?.slotId) {
      Slots.release(target.slotId);
    }
    return filtered;
  },
};

const Sessions = {
  CLIENT_KEY: "agenda_current_client",
  ADMIN_KEY: "agenda_admin_session",
  setClient(id) {
    sessionStorage.setItem(this.CLIENT_KEY, id);
  },
  getClient() {
    return sessionStorage.getItem(this.CLIENT_KEY);
  },
  clearClient() {
    sessionStorage.removeItem(this.CLIENT_KEY);
  },
  setAdmin(email) {
    sessionStorage.setItem(this.ADMIN_KEY, email);
  },
  getAdmin() {
    return sessionStorage.getItem(this.ADMIN_KEY);
  },
  clearAdmin() {
    sessionStorage.removeItem(this.ADMIN_KEY);
  },
};

const Formatter = {
  date(dateStr) {
    if (!dateStr) return "-";
    // Corrige problema de fuso horário ao criar data local
    const [year, month, day] = dateStr.split('-');
    const date = new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
    const intl = new Intl.DateTimeFormat("pt-BR", {
      weekday: "short",
      day: "2-digit",
      month: "short",
    });
    return intl.format(date);
  },
  time(timeStr) {
    return timeStr ? timeStr.slice(0, 5) : "-";
  },
  statusLabel(status) {
    const map = {
      pending: "Agendado",
      confirmed: "Confirmado",
      cancelled: "Cancelado",
    };
    return map[status] || "Agendado";
  },
};

const Helpers = {
  generateCode() {
    const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    let code = "";
    for (let i = 0; i < 6; i += 1) {
      code += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    return code;
  },
  
  formatPhone(value) {
    // Remove tudo que não é dígito
    let cleaned = value.replace(/\D/g, '');
    
    // Limita a 11 dígitos (DDD + 9 + 8 dígitos)
    cleaned = cleaned.substring(0, 11);
    
    // Aplica a máscara
    if (cleaned.length <= 2) {
      return cleaned;
    } else if (cleaned.length <= 7) {
      return `(${cleaned.substring(0, 2)}) ${cleaned.substring(2)}`;
    } else {
      return `(${cleaned.substring(0, 2)}) ${cleaned.substring(2, 7)}-${cleaned.substring(7)}`;
    }
  },
  
  validatePhone(phone) {
    const cleaned = phone.replace(/\D/g, '');
    return cleaned.length === 11 && cleaned.substring(2, 3) === '9';
  },
  
  formatSlot(slot) {
    if (!slot) return "-";
    const label = slot.label ? `${slot.label} · ` : "";
    return `${label}${Formatter.date(slot.date)} • ${Formatter.time(slot.time)}`;
  },
  formatAppointmentSlot(appointment) {
    if (!appointment) return "-";
    const label = appointment.slotLabel ? `${appointment.slotLabel} · ` : "";
    return `${label}${Formatter.date(appointment.date)} • ${Formatter.time(
      appointment.time
    )}`;
  },
  toast(message, cssId = "dashboard-toast") {
    const toastEl = document.getElementById(cssId);
    if (!toastEl) return;
    toastEl.querySelector(".toast-body").textContent = message;
    const toast = bootstrap.Toast.getOrCreateInstance(toastEl);
    toast.show();
  },
};

function initHome() {
  const form = document.getElementById("booking-form");
  const yearLabel = document.getElementById("year");
  const slotSelect = document.getElementById("slot-select");
  const slotCounter = document.getElementById("slot-counter");
  const slotEmpty = document.getElementById("slot-empty");
  const serviceSelect = document.getElementById("service-select");

  if (yearLabel) {
    yearLabel.textContent = new Date().getFullYear();
  }

  function renderSlots() {
    const currentService = serviceSelect?.value || "";

    if (!currentService) {
      if (slotSelect) {
        slotSelect.disabled = true;
        slotSelect.innerHTML =
          '<option value="">Selecione um serviço primeiro</option>';
      }
      if (slotCounter) {
        slotCounter.textContent = "Selecione um serviço";
      }
      if (slotEmpty) {
        slotEmpty.classList.add("d-none");
      }
      return;
    }

    const slots = Slots.available(currentService);
    if (slotSelect) {
      if (!slots.length) {
        slotSelect.innerHTML =
          '<option value="">Nenhum horário disponível</option>';
        slotSelect.disabled = true;
      } else {
        slotSelect.disabled = false;
        slotSelect.innerHTML = [
          '<option value="">Selecione um horário</option>',
          ...slots.map(
            (slot) =>
              `<option value="${slot.id}">${Helpers.formatSlot(slot)}</option>`
          ),
        ].join("");
      }
    }
    if (slotCounter) {
      slotCounter.textContent = slots.length
        ? `${slots.length} disponíveis`
        : "Sem horários";
    }
    if (slotEmpty) {
      slotEmpty.classList.toggle("d-none", Boolean(slots.length));
    }
  }

  renderSlots();
  window.addEventListener("slots:updated", renderSlots);
  serviceSelect?.addEventListener("change", renderSlots);

  if (form) {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const data = new FormData(form);
      const slotId = data.get("slotId");
      const slot = Slots.find(slotId);
      const alertExisting = form.querySelector(".alert");
      if (alertExisting) alertExisting.remove();
      
      if (!slot || slot.isBooked) {
        const warning = document.createElement("div");
        warning.className = "alert alert-danger mt-3";
        warning.textContent =
          "Horário indisponível. Escolha outro horário liberado.";
        form.appendChild(warning);
        renderSlots();
        return;
      }

      // Validação de telefone (se existir)
      const phoneField = data.get("clientPhone");
      if (phoneField) {
        const clientPhone = phoneField.trim();
        if (!Helpers.validatePhone(clientPhone)) {
          const warning = document.createElement("div");
          warning.className = "alert alert-danger mt-3";
          warning.textContent = "Telefone deve ter formato: (11) 99999-9999";
          form.appendChild(warning);
          return;
        }
      }

      const appointment = {
        id: crypto.randomUUID(),
        code: Helpers.generateCode(),
        clientName: data.get("clientName").trim(),
        clientEmail: data.get("clientEmail").trim().toLowerCase(),
        clientPhone: phoneField ? phoneField.trim() : "",
        service: data.get("service"),
        slotId,
        slotLabel: slot.label,
        date: slot.date,
        time: slot.time,
        notes: data.get("notes")?.trim() || "",
        status: "pending",
        createdAt: new Date().toISOString(),
      };
      Storage.upsert(appointment);
      Slots.reserve(slotId);
      form.reset();
      renderSlots();

      const feedback = document.createElement("div");
      feedback.className = "alert alert-success mt-3";
      feedback.innerHTML = `
        <strong>Pronto!</strong> Código de acompanhamento:
        <span class="badge-code">${appointment.code}</span>
      `;
      form.appendChild(feedback);
    });
  }
  
  // Máscara de telefone
  const phoneInput = document.querySelector('input[name="clientPhone"]');
  if (phoneInput) {
    phoneInput.addEventListener('input', (event) => {
      event.target.value = Helpers.formatPhone(event.target.value);
    });
  }
}

function initLogin() {
  const form = document.getElementById("client-login-form");
  if (!form) return;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const email = data.get("email").trim().toLowerCase();
    const code = data.get("code").trim().toUpperCase();
    const appointments = Storage.get();
    const match = appointments.find(
      (item) => item.clientEmail === email && item.code === code
    );
    const alertBox = form.querySelector(".alert-danger");
    if (alertBox) alertBox.remove();

    if (!match) {
      const error = document.createElement("div");
      error.className = "alert alert-danger mt-3";
      error.textContent = "Agendamento não encontrado. Confira os dados.";
      form.appendChild(error);
      return;
    }
    Sessions.setClient(match.id);
    window.location.href = "dashboard.html";
  });
}

function initDashboard() {
  const appointmentId = Sessions.getClient();
  if (!appointmentId) {
    window.location.href = "login.html";
    return;
  }

  const appointments = Storage.get();
  const appointment = appointments.find((item) => item.id === appointmentId);
  if (!appointment) {
    Sessions.clearClient();
    window.location.href = "login.html";
    return;
  }

  const nameTarget = document.getElementById("client-name");
  const detailsTarget = document.getElementById("appointment-details");
  const logoutBtn = document.getElementById("logout-btn");
  const cancelBtn = document.getElementById("cancel-btn");
  const rescheduleForm = document.getElementById("reschedule-form");
  const rescheduleSelect = document.getElementById("reschedule-slot-select");
  const rescheduleCounter = document.getElementById("reschedule-slot-counter");
  const rescheduleEmpty = document.getElementById("reschedule-slot-empty");

  function renderDashboard() {
    if (nameTarget) {
      nameTarget.textContent = `Olá, ${appointment.clientName.split(" ")[0]}!`;
    }
    if (detailsTarget) {
      detailsTarget.innerHTML = `
        <dt class="col-sm-4">Serviço</dt>
        <dd class="col-sm-8">${appointment.service}</dd>
        <dt class="col-sm-4">Data</dt>
        <dd class="col-sm-8">${Formatter.date(appointment.date)}</dd>
        <dt class="col-sm-4">Hora</dt>
        <dd class="col-sm-8">${Formatter.time(appointment.time)}</dd>
        <dt class="col-sm-4">Status</dt>
        <dd class="col-sm-8"><span class="status-chip ${appointment.status}">${Formatter.statusLabel(
        appointment.status
      )}</span></dd>
        <dt class="col-sm-4">Código</dt>
        <dd class="col-sm-8 badge-code">${appointment.code}</dd>
      `;
    }
  }

  function renderRescheduleSlots() {
    if (!rescheduleSelect) return;
    const slots = Slots.available(appointment.service).filter(
      (slot) => slot.id !== appointment.slotId
    );
    if (!slots.length) {
      rescheduleSelect.innerHTML =
        '<option value="">Sem horários disponíveis</option>';
      rescheduleSelect.disabled = true;
      rescheduleEmpty?.classList.remove("d-none");
    } else {
      rescheduleSelect.disabled = false;
      rescheduleSelect.innerHTML = [
        '<option value="">Selecione um novo horário</option>',
        ...slots.map(
          (slot) =>
            `<option value="${slot.id}">${Helpers.formatSlot(slot)}</option>`
        ),
      ].join("");
      rescheduleEmpty?.classList.add("d-none");
    }
    if (rescheduleCounter) {
      rescheduleCounter.textContent = slots.length
        ? `${slots.length} disponíveis`
        : "Sem horários";
    }
  }

  renderDashboard();
  renderRescheduleSlots();
  window.addEventListener("slots:updated", renderRescheduleSlots);

  logoutBtn?.addEventListener("click", () => {
    Sessions.clearClient();
    window.location.href = "login.html";
  });

  cancelBtn?.addEventListener("click", () => {
    if (appointment.slotId) {
      Slots.release(appointment.slotId);
    }
    appointment.status = "cancelled";
    Storage.upsert(appointment);
    renderDashboard();
    renderRescheduleSlots();
    Helpers.toast("Agendamento cancelado.");
  });

  rescheduleForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(rescheduleForm);
    const slotId = data.get("slotId");
    const slot = Slots.find(slotId);
    if (!slot || slot.isBooked) {
      Helpers.toast("Horário indisponível. Escolha outro.");
      renderRescheduleSlots();
      return;
    }
    if (appointment.slotId) {
      Slots.release(appointment.slotId);
    }
    appointment.slotId = slotId;
    appointment.slotLabel = slot.label;
    appointment.date = slot.date;
    appointment.time = slot.time;
    appointment.status = "confirmed";
    Slots.reserve(slotId);
    Storage.upsert(appointment);
    renderDashboard();
    renderRescheduleSlots();
    rescheduleForm.reset();
    Helpers.toast("Horário reagendado com sucesso.");
  });
}

function renderAdminCards(list, target) {
  if (!target) return;
  if (!list.length) {
    target.innerHTML = "";
    return;
  }
  const ordered = [...list].sort((a, b) =>
    `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)
  );

  const visible = ordered.slice(0, 5);

  let html = visible
    .map(
      (item) => `
      <div class="card mb-3">
        <div class="card-body">
          <div class="d-flex justify-content-between align-items-start">
            <div>
              <h4 class="h6 mb-1">${item.clientName}</h4>
              <p class="mb-0 text-muted small">${item.clientEmail}</p>
              ${item.clientPhone ? `<p class="mb-0 text-muted small">${item.clientPhone}</p>` : ''}
            </div>
            <span class="status-chip ${item.status}">${Formatter.statusLabel(
        item.status
      )}</span>
          </div>
          <div class="row mt-3 small">
            <div class="col-6">Serviço: <strong>${item.service}</strong></div>
            <div class="col-6 text-end">${Formatter.date(
              item.date
            )} • ${Formatter.time(item.time)}</div>
          </div>
          <div class="d-flex gap-2 mt-3">
            <button class="btn btn-sm btn-outline-success" data-action="confirm" data-id="${item.id}">
              Confirmar
            </button>
            <button class="btn btn-sm btn-outline-danger" data-action="delete" data-id="${
              item.id
            }">Excluir</button>
          </div>
        </div>
      </div>
    `
    )
    .join("");

  if (ordered.length > 5) {
    html += `<p class="text-muted small mt-2 text-center">Mostrando 5 de ${ordered.length} agendamentos</p>`;
  }

  target.innerHTML = html;
}

function adminSummary(list) {
  return list.reduce(
    (acc, item) => {
      acc[item.status] = (acc[item.status] || 0) + 1;
      return acc;
    },
    { pending: 0, confirmed: 0, cancelled: 0 }
  );
}

function initAdmin() {
  const loginForm = document.getElementById("admin-login-form");
  const dashboardSection = document.getElementById("admin-dashboard-section");
  const loginSection = document.getElementById("admin-login-section");
  const listTargetConsulta = document.getElementById("admin-appointments-consulta");
  const listTargetExame = document.getElementById("admin-appointments-exame");
  const summaryTarget = document.getElementById("admin-summary");
  const searchInput = document.getElementById("admin-search");
  const confirmAllBtn = document.getElementById("confirm-all-btn");
  const exportBtn = document.getElementById("export-btn");
  const logoutBtn = document.getElementById("admin-logout");
  const emptyLabel = document.getElementById("admin-empty");
  const slotForm = document.getElementById("slot-form");
  const slotList = document.getElementById("slot-list");
  const slotCountBadge = document.getElementById("slot-count-badge");
  const slotEmptyList = document.getElementById("slot-empty-list");

  function render() {
    const appointments = Storage.get();
    const search = searchInput?.value.toLowerCase() || "";
    const filtered = appointments.filter(
      (item) =>
        item.clientName.toLowerCase().includes(search) ||
        item.service.toLowerCase().includes(search)
    );
    const consultas = filtered.filter((item) => item.service === "consulta");
    const exames = filtered.filter((item) => item.service === "exame");

    renderAdminCards(consultas, listTargetConsulta);
    renderAdminCards(exames, listTargetExame);
    if (emptyLabel) {
      emptyLabel.classList.toggle(
        "d-none",
        Boolean(consultas.length || exames.length)
      );
    }
    if (summaryTarget) {
      const stats = adminSummary(appointments);
      summaryTarget.innerHTML = `
        <li class="d-flex justify-content-between"><span>Pendentes</span> <strong>${stats.pending}</strong></li>
        <li class="d-flex justify-content-between"><span>Confirmados</span> <strong>${stats.confirmed}</strong></li>
        <li class="d-flex justify-content-between"><span>Cancelados</span> <strong>${stats.cancelled}</strong></li>
      `;
    }
  }

  function renderSlotsAdmin() {
    if (!slotList) return;
    const slots = Slots.sort(Slots.get());
    const availableCount = slots.filter((slot) => !slot.isBooked).length;
    if (slotCountBadge) {
      slotCountBadge.textContent = `${availableCount} disponíveis`;
    }
    if (!slots.length) {
      slotList.innerHTML = "";
      slotEmptyList?.classList.remove("d-none");
      return;
    }
    slotEmptyList?.classList.add("d-none");
    slotList.innerHTML = slots
      .map(
        (slot) => `
        <div class="card mb-3 border-0 shadow-sm">
          <div class="card-body">
            <div class="d-flex justify-content-between align-items-center">
              <div>
                <h4 class="h6 mb-1">${slot.label || "Horário disponível"}</h4>
                <p class="text-muted small mb-0">${Formatter.date(slot.date)} • ${Formatter.time(
          slot.time
        )}</p>
              </div>
              <span class="status-chip ${slot.isBooked ? "pending" : "confirmed"}">${
          slot.isBooked ? "Reservado" : "Disponível"
        }</span>
            </div>
            <div class="d-flex gap-2 mt-3">
              ${
                slot.isBooked
                  ? `<button class="btn btn-sm btn-outline-warning" data-slot-action="release" data-slot-id="${slot.id}">Liberar horário</button>`
                  : `<button class="btn btn-sm btn-outline-danger" data-slot-action="delete" data-slot-id="${slot.id}">Remover</button>`
              }
            </div>
          </div>
        </div>
      `
      )
      .join("");
  }

  function enterDashboard() {
    loginSection?.classList.add("d-none");
    dashboardSection?.classList.remove("d-none");
    logoutBtn?.removeAttribute("hidden");
    render();
    renderSlotsAdmin();
  }

  const hasSession = Sessions.getAdmin();
  if (hasSession) {
    enterDashboard();
  }

  loginForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(loginForm);
    const email = data.get("email").trim().toLowerCase();
    const password = data.get("password");
    const validEmail = "admin@agendafacil.com";
    const validPassword = "admin123";
    const error = loginForm.querySelector(".alert-danger");
    if (error) error.remove();
    if (email === validEmail && password === validPassword) {
      Sessions.setAdmin(email);
      enterDashboard();
    } else {
      const alert = document.createElement("div");
      alert.className = "alert alert-danger mt-3";
      alert.textContent = "Credenciais inválidas.";
      loginForm.appendChild(alert);
    }
  });

  logoutBtn?.addEventListener("click", () => {
    Sessions.clearAdmin();
    window.location.reload();
  });

  slotForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(slotForm);
    const service = data.get("slotService");
    if (!service) return;
    const slotDate = data.get("slotDate");
    const slotTime = data.get("slotTime");
    if (!slotDate || !slotTime) return;
    const existing = Slots.get().find(
      (slot) =>
        slot.date === slotDate &&
        slot.time === slotTime &&
        (slot.service || "consulta") === service
    );
    if (existing) {
      alert("Já existe um horário cadastrado para esta data e hora.");
      return;
    }
    Slots.create({
      date: slotDate,
      time: slotTime,
      label: data.get("slotLabel"),
      service,
    });
    slotForm.reset();
    renderSlotsAdmin();
  });

  slotList?.addEventListener("click", (event) => {
    const target = event.target.closest("button[data-slot-action]");
    if (!target) return;
    const action = target.dataset.slotAction;
    const slotId = target.dataset.slotId;
    const slot = Slots.find(slotId);
    if (!slot) return;
    if (action === "release") {
      Slots.release(slotId);
    } else if (action === "delete") {
      if (slot.isBooked) {
        alert("Este horário está reservado. Libere antes de remover.");
        return;
      }
      Slots.delete(slotId);
    }
    renderSlotsAdmin();
  });

  window.addEventListener("slots:updated", renderSlotsAdmin);

  function handleAppointmentClick(event) {
    const target = event.target.closest("button[data-action]");
    if (!target) return;
    const id = target.dataset.id;
    const action = target.dataset.action;
    const appointments = Storage.get();
    const appointment = appointments.find((item) => item.id === id);
    if (!appointment) return;

    if (action === "delete") {
      if (confirm(`Excluir agendamento de ${appointment.clientName}?`)) {
        Storage.delete(id);
        render();
      }
    } else if (action === "confirm") {
      appointment.status = "confirmed";
      Storage.upsert(appointment);
      render();
    }
  }

  listTargetConsulta?.addEventListener("click", handleAppointmentClick);
  listTargetExame?.addEventListener("click", handleAppointmentClick);

  searchInput?.addEventListener("input", render);

  confirmAllBtn?.addEventListener("click", () => {
    const appointments = Storage.get().map((item) =>
      item.status === "pending" ? { ...item, status: "confirmed" } : item
    );
    Storage.save(appointments);
    render();
  });

  exportBtn?.addEventListener("click", () => {
    const appointments = Storage.get();
    if (!appointments.length) return;
    const header = [
      "Cliente",
      "Email", 
      "Telefone",
      "Serviço",
      "Data",
      "Hora",
      "Status",
      "Código",
    ];
    const rows = appointments.map((item) => [
      item.clientName,
      item.clientEmail,
      item.clientPhone || "",
      item.service,
      item.date,
      item.time,
      item.status,
      item.code,
    ]);
    const csv = [header, ...rows].map((row) => row.join(";")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "agendamentos.csv";
    link.click();
    URL.revokeObjectURL(url);
  });
}

document.addEventListener("DOMContentLoaded", () => {
  const page = document.body.dataset.page;
  switch (page) {
    case "home":
      initHome();
      break;
    case "login":
      initLogin();
      break;
    case "dashboard":
      initDashboard();
      break;
    case "admin":
      initAdmin();
      break;
    default:
      break;
  }
});
