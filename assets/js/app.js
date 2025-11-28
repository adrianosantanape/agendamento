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
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const allSlots = this.get();
      if (!Array.isArray(allSlots)) {
        console.warn("Slots.get() não retornou um array");
        return [];
      }
      return this.sort(
        allSlots.filter((slot) => {
          try {
            if (!slot || !slot.date) return false;
            const [year, month, day] = slot.date.split('-');
            if (!year || !month || !day) return false;
            const slotDate = new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
            const sameService = !service || slot.service === service;
            return !slot.isBooked && slotDate >= today && sameService;
          } catch (error) {
            console.error("Erro ao processar slot:", error, slot);
            return false;
          }
        })
      );
    } catch (error) {
      console.error("Erro em Slots.available:", error);
      return [];
    }
  },
  next() {
    return this.available()[0];
  },
};

const Storage = {
  KEY: "agenda_facil_appointments",
  get() {
    try {
      const raw = localStorage.getItem(this.KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      console.error("Erro ao ler Storage:", error);
      return [];
    }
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
  SESSION_TIMEOUT: 8 * 60 * 60 * 1000, // 8 horas em milissegundos
  
  setClient(id) {
    try {
      const sessionData = {
        id: id,
        timestamp: Date.now()
      };
      sessionStorage.setItem(this.CLIENT_KEY, JSON.stringify(sessionData));
    } catch (error) {
      console.error("Erro ao criar sessão do cliente:", error);
      throw error;
    }
  },
  
  getClient() {
    try {
      const raw = sessionStorage.getItem(this.CLIENT_KEY);
      if (!raw) return null;
      
      const sessionData = JSON.parse(raw);
      // Verifica se a sessão expirou (8 horas)
      if (Date.now() - sessionData.timestamp > this.SESSION_TIMEOUT) {
        this.clearClient();
        return null;
      }
      
      return sessionData.id;
    } catch (error) {
      console.error("Erro ao ler sessão do cliente:", error);
      this.clearClient();
      return null;
    }
  },
  
  clearClient() {
    try {
      sessionStorage.removeItem(this.CLIENT_KEY);
    } catch (error) {
      console.error("Erro ao limpar sessão do cliente:", error);
    }
  },
  
  setAdmin(email) {
    try {
      const sessionData = {
        email: email,
        timestamp: Date.now()
      };
      sessionStorage.setItem(this.ADMIN_KEY, JSON.stringify(sessionData));
    } catch (error) {
      console.error("Erro ao criar sessão do admin:", error);
      throw error;
    }
  },
  
  getAdmin() {
    try {
      const raw = sessionStorage.getItem(this.ADMIN_KEY);
      if (!raw) return null;
      
      const sessionData = JSON.parse(raw);
      // Verifica se a sessão expirou (8 horas)
      if (Date.now() - sessionData.timestamp > this.SESSION_TIMEOUT) {
        this.clearAdmin();
        return null;
      }
      
      return sessionData.email;
    } catch (error) {
      console.error("Erro ao ler sessão do admin:", error);
      this.clearAdmin();
      return null;
    }
  },
  
  clearAdmin() {
    try {
      sessionStorage.removeItem(this.ADMIN_KEY);
    } catch (error) {
      console.error("Erro ao limpar sessão do admin:", error);
    }
  },
  
  // Verifica se há alguma sessão ativa
  hasAnySession() {
    return this.getClient() !== null || this.getAdmin() !== null;
  },
  
  // Limpa todas as sessões
  clearAll() {
    this.clearClient();
    this.clearAdmin();
  }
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
  // Sanitização de entrada para prevenir XSS
  sanitizeInput(input) {
    if (typeof input !== 'string') return '';
    const div = document.createElement('div');
    div.textContent = input;
    return div.innerHTML;
  },
  
  // Validação de email
  validateEmail(email) {
    if (!email || typeof email !== 'string') return false;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email.trim());
  },
  
  // Validação de nome (apenas letras, espaços e alguns caracteres especiais)
  validateName(name) {
    if (!name || typeof name !== 'string') return false;
    const nameRegex = /^[a-zA-ZÀ-ÿ\s'-]{2,100}$/;
    return nameRegex.test(name.trim());
  },
  
  // Sanitização de código (apenas alfanumérico)
  sanitizeCode(code) {
    if (!code || typeof code !== 'string') return '';
    return code.replace(/[^A-Z0-9]/gi, '').toUpperCase().substring(0, 10);
  },
  
  generateCode() {
    const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    let code = "";
    for (let i = 0; i < 6; i += 1) {
      code += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    return code;
  },
  
  formatPhone(value) {
    if (!value) return '';
    
    // Remove tudo que não é dígito
    let cleaned = value.replace(/\D/g, '');
    
    // Limita a 11 dígitos (DDD + 9 + 8 dígitos)
    cleaned = cleaned.substring(0, 11);
    
    // Aplica a máscara brasileira
    if (cleaned.length <= 2) {
      return cleaned;
    } else if (cleaned.length <= 6) {
      return `(${cleaned.substring(0, 2)}) ${cleaned.substring(2)}`;
    } else if (cleaned.length <= 10) {
      return `(${cleaned.substring(0, 2)}) ${cleaned.substring(2, 6)}-${cleaned.substring(6)}`;
    } else {
      return `(${cleaned.substring(0, 2)}) ${cleaned.substring(2, 7)}-${cleaned.substring(7)}`;
    }
  },
  
  validatePhone(phone) {
    if (!phone) return false;
    const cleaned = phone.replace(/\D/g, '');
    
    // Deve ter 11 dígitos (DDD + 9 + 8 dígitos)
    if (cleaned.length !== 11) return false;
    
    // DDD deve ser válido (11-99)
    const ddd = parseInt(cleaned.substring(0, 2));
    if (ddd < 11 || ddd > 99) return false;
    
    // Terceiro dígito deve ser 9 (celular)
    if (cleaned.substring(2, 3) !== '9') return false;
    
    // Quarto dígito deve ser 6-9 (padrão celular brasileiro)
    const fourthDigit = parseInt(cleaned.substring(3, 4));
    if (fourthDigit < 6 || fourthDigit > 9) return false;
    
    return true;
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
  console.log("Iniciando initHome...");
  
  try {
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
      try {
        const currentService = serviceSelect?.value || "";
        console.log("Renderizando slots para serviço:", currentService);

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

        if (typeof Slots === 'undefined' || typeof Slots.available !== 'function') {
          console.error("Slots.available não está disponível");
          return;
        }

        const slots = Slots.available(currentService);
        console.log("Slots disponíveis:", slots.length);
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
      } catch (error) {
        console.error("Erro ao renderizar slots:", error);
      }
    }

    renderSlots();
    window.addEventListener("slots:updated", renderSlots);
    if (serviceSelect) {
      serviceSelect.addEventListener("change", renderSlots);
    }
    
    console.log("initHome configurado com sucesso");
  } catch (error) {
    console.error("Erro ao inicializar initHome:", error);
  }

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
  console.log("Iniciando setup de login...");
  
  function setupClientLogin() {
    const form = document.getElementById("client-login-form");
    if (!form) {
      console.warn("Formulário de login não encontrado, tentando novamente...");
      // Retry após um pequeno delay
      setTimeout(setupClientLogin, 200);
      return;
    }
    
    console.log("Formulário encontrado, configurando...");
    
    // Remove event listeners anteriores se existirem
    const newForm = form.cloneNode(true);
    if (form.parentNode) {
      form.parentNode.replaceChild(newForm, form);
    }
    
    const loginForm = document.getElementById("client-login-form");
    if (!loginForm) {
      console.error("Erro ao recriar formulário");
      return;
    }
    
    loginForm.addEventListener("submit", function(event) {
      event.preventDefault();
      event.stopPropagation();
      
      // Remove alertas anteriores
      const existingAlerts = loginForm.querySelectorAll(".alert");
      existingAlerts.forEach(alert => alert.remove());
      
      const emailInput = loginForm.querySelector('input[name="email"]');
      const codeInput = loginForm.querySelector('input[name="code"]');
      
      if (!emailInput || !codeInput) {
        showError(loginForm, "Erro: Campos não encontrados!");
        return;
      }
      
      const email = emailInput.value.trim();
      const code = codeInput.value.trim();
      
      // Validação de email
      if (!email) {
        showError(loginForm, "Por favor, informe seu e-mail.");
        return;
      }
      
      if (!Helpers.validateEmail(email)) {
        showError(loginForm, "Por favor, informe um e-mail válido.");
        return;
      }
      
      // Validação e sanitização de código
      if (!code) {
        showError(loginForm, "Por favor, informe o código de agendamento.");
        return;
      }
      
      const sanitizedCode = Helpers.sanitizeCode(code);
      if (sanitizedCode.length < 4) {
        showError(loginForm, "O código deve ter pelo menos 4 caracteres.");
        return;
      }
      
      const normalizedEmail = email.toLowerCase().trim();
      const normalizedCode = sanitizedCode;
      
      // Busca agendamento
      let appointments = [];
      try {
        appointments = Storage.get();
      } catch (error) {
        console.error("Erro ao buscar agendamentos:", error);
        showError(loginForm, "Erro ao carregar dados. Tente novamente.");
        return;
      }
      
      if (!Array.isArray(appointments)) {
        appointments = [];
      }
      
      // Busca o agendamento correspondente
      console.log("Procurando agendamento para:", normalizedEmail, normalizedCode);
      console.log("Total de agendamentos:", appointments.length);
      
      const match = appointments.find(function(item) {
        if (!item || !item.clientEmail || !item.code) return false;
        const itemEmail = item.clientEmail.toLowerCase().trim();
        const itemCode = item.code.toUpperCase().replace(/\s/g, '');
        console.log("Comparando:", itemEmail, "===", normalizedEmail, "&&", itemCode, "===", normalizedCode);
        return itemEmail === normalizedEmail && itemCode === normalizedCode;
      });
      
      if (!match) {
        showError(loginForm, "Agendamento não encontrado. Verifique o e-mail e código informados.");
        return;
      }
      
      // Verifica se o agendamento não foi cancelado
      if (match.status === 'cancelled') {
        showError(loginForm, "Este agendamento foi cancelado. Entre em contato para mais informações.");
        return;
      }
      
      // Cria sessão e redireciona
      try {
        Sessions.setClient(match.id);
        window.location.href = "dashboard.html";
      } catch (error) {
        console.error("Erro ao criar sessão:", error);
        showError(loginForm, "Erro ao processar login. Tente novamente.");
      }
    });
  }
  
  function showError(form, message) {
    const error = document.createElement("div");
    error.className = "alert alert-danger mt-3";
    error.textContent = message;
    form.appendChild(error);
    // Scroll para o erro
    error.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  
  // Chama setupClientLogin
  setupClientLogin();
}

function initDashboard() {
  // Proteção de rota - verifica se há sessão válida
  const appointmentId = Sessions.getClient();
  if (!appointmentId) {
    console.warn("Acesso negado: nenhuma sessão encontrada");
    Sessions.clearClient();
    window.location.href = "login.html";
    return;
  }

  // Busca o agendamento
  let appointments = [];
  try {
    appointments = Storage.get();
  } catch (error) {
    console.error("Erro ao carregar agendamentos:", error);
    Sessions.clearClient();
    window.location.href = "login.html";
    return;
  }
  
  if (!Array.isArray(appointments)) {
    appointments = [];
  }
  
  const appointment = appointments.find((item) => item && item.id === appointmentId);
  if (!appointment) {
    console.warn("Agendamento não encontrado para a sessão:", appointmentId);
    Sessions.clearClient();
    window.location.href = "login.html";
    return;
  }
  
  // Verifica se o agendamento ainda é válido
  if (!appointment.clientEmail || !appointment.code) {
    console.warn("Agendamento inválido");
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

const Patients = {
  KEY: "agenda_facil_patients",
  get() {
    const raw = localStorage.getItem(this.KEY);
    return raw ? JSON.parse(raw) : [];
  },
  save(items) {
    localStorage.setItem(this.KEY, JSON.stringify(items));
    window.dispatchEvent(new Event("patients:updated"));
    return items;
  },
  create(patientData) {
    const patient = {
      id: crypto.randomUUID(),
      name: patientData.name?.trim() || "",
      email: patientData.email?.trim().toLowerCase() || "",
      phone: patientData.phone?.trim() || "",
      birthDate: patientData.birthDate || "",
      gender: patientData.gender || "",
      address: patientData.address?.trim() || "",
      city: patientData.city?.trim() || "",
      zipCode: patientData.zipCode?.trim() || "",
      medicalNotes: patientData.medicalNotes?.trim() || "",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const data = this.get();
    data.push(patient);
    this.save(data);
    return patient;
  },
  update(id, patientData) {
    const data = this.get();
    const index = data.findIndex(patient => patient.id === id);
    if (index === -1) return null;
    
    const updatedPatient = {
      ...data[index],
      name: patientData.name?.trim() || data[index].name,
      email: patientData.email?.trim().toLowerCase() || data[index].email,
      phone: patientData.phone?.trim() || data[index].phone,
      birthDate: patientData.birthDate || data[index].birthDate,
      gender: patientData.gender || data[index].gender,
      address: patientData.address?.trim() || data[index].address,
      city: patientData.city?.trim() || data[index].city,
      zipCode: patientData.zipCode?.trim() || data[index].zipCode,
      medicalNotes: patientData.medicalNotes?.trim() || data[index].medicalNotes,
      updatedAt: new Date().toISOString(),
    };
    
    data[index] = updatedPatient;
    this.save(data);
    return updatedPatient;
  },
  delete(id) {
    const filtered = this.get().filter(patient => patient.id !== id);
    this.save(filtered);
  },
  find(id) {
    return this.get().find(patient => patient.id === id);
  },
  findByEmail(email) {
    return this.get().find(patient => patient.email.toLowerCase() === email.toLowerCase());
  },
  search(query) {
    if (!query) return this.get();
    const searchTerm = query.toLowerCase();
    return this.get().filter(patient => 
      patient.name.toLowerCase().includes(searchTerm) ||
      patient.email.toLowerCase().includes(searchTerm) ||
      patient.phone.includes(searchTerm)
    );
  }
};

function getClientHistory(clientEmail) {
  const appointments = Storage.get().filter(
    appointment => appointment.clientEmail === clientEmail
  );
  
  // Conta reagendamentos (agendamentos que foram atualizados após criação)
  const rescheduled = appointments.filter(a => 
    a.updatedAt && a.updatedAt !== a.createdAt && a.status !== 'cancelled'
  ).length;
  
  const confirmed = appointments.filter(a => a.status === 'confirmed').length;
  const cancelled = appointments.filter(a => a.status === 'cancelled').length;
  const pending = appointments.filter(a => a.status === 'pending').length;
  
  return {
    total: appointments.length,
    confirmed,
    cancelled,
    pending,
    rescheduled,
    appointments: appointments.sort((a, b) => {
      const dateA = new Date(`${a.date}T${a.time}`);
      const dateB = new Date(`${b.date}T${b.time}`);
      return dateB - dateA; // Mais recente primeiro
    })
  };
}

function showClientHistory(clientEmail, clientName) {
  const modal = document.getElementById('clientHistoryModal');
  const modalTitle = document.getElementById('clientHistoryModalLabel');
  const content = document.getElementById('client-history-content');
  
  modalTitle.innerHTML = `<i class="bi bi-clock-history me-2"></i>Histórico - ${clientName}`;
  
  const history = getClientHistory(clientEmail);
  
  let html = `
    <div class="row mb-4">
      <div class="col-md-3 col-6 mb-3">
        <div class="card bg-primary bg-opacity-10 border-primary border-opacity-25 text-center">
          <div class="card-body py-3">
            <h3 class="h4 text-primary mb-0">${history.total}</h3>
            <small class="text-muted">Total</small>
          </div>
        </div>
      </div>
      <div class="col-md-3 col-6 mb-3">
        <div class="card bg-success bg-opacity-10 border-success border-opacity-25 text-center">
          <div class="card-body py-3">
            <h3 class="h4 text-success mb-0">${history.confirmed}</h3>
            <small class="text-muted">Compareceu</small>
          </div>
        </div>
      </div>
      <div class="col-md-3 col-6 mb-3">
        <div class="card bg-danger bg-opacity-10 border-danger border-opacity-25 text-center">
          <div class="card-body py-3">
            <h3 class="h4 text-danger mb-0">${history.cancelled}</h3>
            <small class="text-muted">Cancelou</small>
          </div>
        </div>
      </div>
      <div class="col-md-3 col-6 mb-3">
        <div class="card bg-warning bg-opacity-10 border-warning border-opacity-25 text-center">
          <div class="card-body py-3">
            <h3 class="h4 text-warning mb-0">${history.rescheduled}</h3>
            <small class="text-muted">Reagendou</small>
          </div>
        </div>
      </div>
    </div>
    
    <hr class="my-4">
    
    <h6 class="fw-semibold mb-3">
      <i class="bi bi-calendar-check me-2"></i>Todos os Agendamentos (${history.appointments.length})
    </h6>
  `;
  
  if (history.appointments.length) {
    html += '<div style="max-height: 400px; overflow-y: auto;">';
    html += history.appointments.map(appointment => {
      const isRescheduled = appointment.updatedAt && appointment.updatedAt !== appointment.createdAt;
      const createdDate = new Date(appointment.createdAt).toLocaleString('pt-BR');
      const updatedDate = isRescheduled ? new Date(appointment.updatedAt).toLocaleString('pt-BR') : null;
      
      return `
        <div class="card mb-2 border-0 bg-light">
          <div class="card-body py-2">
            <div class="d-flex justify-content-between align-items-start">
              <div class="flex-grow-1">
                <div class="d-flex align-items-center gap-2 mb-1">
                  <strong>${appointment.service}</strong>
                  <span class="status-chip ${appointment.status} small">${Formatter.statusLabel(appointment.status)}</span>
                  ${isRescheduled ? '<span class="badge bg-warning bg-opacity-25 text-warning small">Reagendado</span>' : ''}
                </div>
                <div class="small text-muted">
                  <i class="bi bi-calendar3 me-1"></i>${Formatter.date(appointment.date)} 
                  <i class="bi bi-clock me-1 ms-2"></i>${Formatter.time(appointment.time)}
                </div>
                ${appointment.notes ? `<div class="small mt-1"><em>"${appointment.notes}"</em></div>` : ''}
                <div class="small text-muted mt-1">
                  <i class="bi bi-plus-circle me-1"></i>Criado em: ${createdDate}
                  ${updatedDate ? `<br><i class="bi bi-pencil me-1"></i>Atualizado em: ${updatedDate}` : ''}
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
    }).join('');
    html += '</div>';
  } else {
    html += '<div class="text-center text-muted py-4"><i class="bi bi-calendar-x fs-1"></i><p>Nenhum agendamento encontrado</p></div>';
  }
  
  content.innerHTML = html;
  
  if (modal && typeof bootstrap !== 'undefined') {
    const bootstrapModal = bootstrap.Modal.getOrCreateInstance(modal);
    bootstrapModal.show();
  }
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
      (item) => {
        let history = { total: 0, confirmed: 0, cancelled: 0, rescheduled: 0 };
        try {
          if (item && item.clientEmail && typeof getClientHistory === 'function') {
            history = getClientHistory(item.clientEmail);
          }
        } catch (error) {
          console.error('Erro ao obter histórico do cliente:', error);
        }
        return `
      <div class="card mb-3">
        <div class="card-body">
          <div class="d-flex justify-content-between align-items-start">
            <div class="flex-grow-1">
              <h4 class="h6 mb-1">
                <a href="#" class="text-decoration-none client-name-link" 
                   data-client-email="${item.clientEmail}" 
                   data-client-name="${item.clientName}"
                   title="Ver histórico completo">
                  ${item.clientName}
                </a>
                <span class="badge bg-info bg-opacity-10 text-info ms-2 small" title="Total: ${history.total} - Compareceu: ${history.confirmed} - Cancelou: ${history.cancelled} - Reagendou: ${history.rescheduled}">
                  📊 ${history.total}
                </span>
              </h4>
              <p class="mb-0 text-muted small">${item.clientEmail}</p>
              ${item.clientPhone ? `<p class="mb-0 text-muted small">${item.clientPhone}</p>` : ''}
              <div class="mt-1 small">
                <span class="badge bg-success bg-opacity-10 text-success me-1" title="Compareceu">✓ ${history.confirmed}</span>
                <span class="badge bg-danger bg-opacity-10 text-danger me-1" title="Cancelou">✗ ${history.cancelled}</span>
                <span class="badge bg-warning bg-opacity-10 text-warning" title="Reagendou">🔄 ${history.rescheduled}</span>
              </div>
            </div>
            <span class="status-chip ${item.status}">${Formatter.statusLabel(item.status)}</span>
          </div>
          <div class="row mt-3 small">
            <div class="col-6">Serviço: <strong>${item.service}</strong></div>
            <div class="col-6 text-end">${Formatter.date(item.date)} • ${Formatter.time(item.time)}</div>
          </div>
          <div class="d-flex gap-2 mt-3">
            <button class="btn btn-sm btn-outline-primary" data-action="edit" data-id="${item.id}" title="Editar">
              <i class="bi bi-pencil"></i> Editar
            </button>
            <button class="btn btn-sm btn-outline-success" data-action="confirm" data-id="${item.id}">
              Confirmar
            </button>
            <button class="btn btn-sm btn-outline-danger" data-action="delete" data-id="${item.id}">Excluir</button>
          </div>
        </div>
      </div>
    `;
      }
    )
    .join("");

  if (ordered.length > 5) {
    html += `<p class="text-muted small mt-2 text-center">Mostrando 5 de ${ordered.length} agendamentos</p>`;
  }

  target.innerHTML = html;
  
  // Adicionar event listeners para os links de histórico
  target.querySelectorAll('.client-name-link').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const email = e.target.dataset.clientEmail || e.target.closest('a').dataset.clientEmail;
      const name = e.target.dataset.clientName || e.target.closest('a').dataset.clientName;
      showClientHistory(email, name);
    });
  });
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

function getTopPatients() {
  try {
    // Verifica se Storage está disponível
    if (typeof Storage === 'undefined' || !Storage.get) {
      console.warn('Storage não está disponível');
      return [];
    }
    
    const appointments = Storage.get();
    if (!appointments || !Array.isArray(appointments)) {
      return [];
    }
    
    // Agrupa por email do cliente e conta confirmados
    const patientStats = {};
    
    appointments.forEach(appointment => {
      try {
        if (!appointment || !appointment.clientEmail) return;
        
        const email = appointment.clientEmail;
        if (!email || typeof email !== 'string') return;
        
        if (!patientStats[email]) {
          patientStats[email] = {
            name: (appointment.clientName && typeof appointment.clientName === 'string') 
              ? appointment.clientName 
              : 'Sem nome',
            email: email,
            confirmed: 0,
            total: 0
          };
        }
        
        patientStats[email].total++;
        if (appointment.status === 'confirmed') {
          patientStats[email].confirmed++;
        }
      } catch (error) {
        console.error('Erro ao processar agendamento no getTopPatients:', error);
        // Continua processando outros agendamentos
      }
    });
    
    // Converte para array e ordena por confirmados (decrescente)
    const patientsArray = Object.values(patientStats)
      .filter(p => p && p.confirmed > 0) // Apenas pacientes que compareceram
      .sort((a, b) => {
        try {
          return (b.confirmed || 0) - (a.confirmed || 0);
        } catch (error) {
          return 0;
        }
      })
      .slice(0, 5); // Top 5
    
    return patientsArray;
  } catch (error) {
    console.error('Erro ao calcular top pacientes:', error);
    return [];
  }
}

function renderTopPatients() {
  try {
    const topPatientsList = document.getElementById('top-patients-list');
    if (!topPatientsList) return;
    
    const topPatients = getTopPatients();
    if (!Array.isArray(topPatients)) {
      console.warn('getTopPatients não retornou um array válido');
      return;
    }
  
  if (!topPatients.length) {
    topPatientsList.innerHTML = `
      <div class="text-center text-muted small py-2">
        <i class="bi bi-people"></i> Nenhum dado ainda
      </div>
    `;
    return;
  }
  
  topPatientsList.innerHTML = topPatients.map((patient, index) => {
    const medal = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `${index + 1}.';
    
    return `
      <div class="top-patient-item d-flex justify-content-between align-items-center mb-2 p-2 rounded bg-light">
        <div class="d-flex align-items-center gap-2 flex-grow-1">
          <span class="small fw-bold text-primary">${medal}</span>
          <div class="flex-grow-1">
            <div class="small fw-semibold text-truncate" style="max-width: 150px;" title="${patient.name}">
              ${patient.name}
            </div>
            <div class="small text-muted">${patient.email}</div>
          </div>
        </div>
        <div class="text-end">
          <span class="badge bg-success bg-opacity-10 text-success">${patient.confirmed}</span>
        </div>
      </div>
    `;
  }).join('');
  
  // Adicionar event listeners para clicar no nome e abrir histórico
  // Usa data attributes para evitar problemas de escopo
  topPatientsList.querySelectorAll('.top-patient-item').forEach((item, index) => {
    // Adiciona data attributes ao elemento
    const patient = topPatients[index];
    if (patient) {
      item.setAttribute('data-patient-email', patient.email || '');
      item.setAttribute('data-patient-name', patient.name || '');
    }
    
    item.style.cursor = 'pointer';
    item.addEventListener('click', function() {
      try {
        const email = this.getAttribute('data-patient-email');
        const name = this.getAttribute('data-patient-name');
        if (email && name && typeof showClientHistory === 'function') {
          showClientHistory(email, name);
        }
      } catch (error) {
        console.error('Erro ao abrir histórico do paciente:', error);
      }
    });
    item.addEventListener('mouseenter', function() {
      this.style.backgroundColor = 'rgba(99, 102, 241, 0.1)';
    });
    item.addEventListener('mouseleave', function() {
      this.style.backgroundColor = '';
    });
  });
  } catch (error) {
    console.error('Erro ao renderizar top pacientes:', error);
    // Garante que o elemento não fique quebrado
    if (topPatientsList) {
      topPatientsList.innerHTML = `
        <div class="text-center text-muted small py-2">
          <i class="bi bi-exclamation-triangle"></i> Erro ao carregar dados
        </div>
      `;
    }
  }
}

function initAdmin() {
  console.log("Iniciando initAdmin...");
  
  try {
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
    
    // Renderizar top 5 pacientes (apenas se o elemento existir)
    try {
      renderTopPatients();
    } catch (error) {
      console.error('Erro ao renderizar top pacientes:', error);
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
                <p class="text-muted small mb-0">${Formatter.date(slot.date)} • ${Formatter.time(slot.time)}</p>
              </div>
              <span class="status-chip ${slot.isBooked ? "pending" : "confirmed"}">${slot.isBooked ? "Reservado" : "Disponível"}</span>
            </div>
            <div class="d-flex gap-2 mt-3">
              ${slot.isBooked ? `<button class="btn btn-sm btn-outline-warning" data-slot-action="release" data-slot-id="${slot.id}">Liberar horário</button>` : `<button class="btn btn-sm btn-outline-danger" data-slot-action="delete" data-slot-id="${slot.id}">Remover</button>`}
            </div>
          </div>
        </div>
      `
      )
      .join("");
  }

  function enterDashboard() {
    // Verifica se há sessão válida antes de entrar
    const adminSession = Sessions.getAdmin();
    if (!adminSession) {
      console.warn("Tentativa de acesso sem sessão válida");
      loginSection?.classList.remove("d-none");
      dashboardSection?.classList.add("d-none");
      logoutBtn?.setAttribute("hidden", "");
      return;
    }
    
    loginSection?.classList.add("d-none");
    dashboardSection?.classList.remove("d-none");
    logoutBtn?.removeAttribute("hidden");
    
    // Inicializa o dashboard
    try {
      render();
      renderSlotsAdmin();
      renderPatientList();
    } catch (error) {
      console.error("Erro ao renderizar dashboard admin:", error);
    }
  }

  // Verifica se já existe uma sessão válida ao carregar a página
  const hasSession = Sessions.getAdmin();
  if (hasSession) {
    // Valida se a sessão ainda é válida (em produção, validaria com servidor)
    const sessionEmail = hasSession.trim().toLowerCase();
    const validEmail = "admin@agendafacil.com";
    if (sessionEmail === validEmail) {
      enterDashboard();
    } else {
      // Sessão inválida, limpa e mostra login
      Sessions.clearAdmin();
    }
  }

  loginForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    event.stopPropagation();
    
    // Remove alertas anteriores
    const existingAlerts = loginForm.querySelectorAll(".alert");
    existingAlerts.forEach(alert => alert.remove());
    
    const data = new FormData(loginForm);
    const email = data.get("email");
    const password = data.get("password");
    
    // Validações
    if (!email || !email.trim()) {
      showAdminError(loginForm, "Por favor, informe o e-mail.");
      return;
    }
    
    if (!password || !password.trim()) {
      showAdminError(loginForm, "Por favor, informe a senha.");
      return;
    }
    
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedPassword = password.trim();
    
    // Validação de formato de email
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(normalizedEmail)) {
      showAdminError(loginForm, "Por favor, informe um e-mail válido.");
      return;
    }
    
    // Credenciais válidas (em produção, isso viria de um servidor seguro)
    const validEmail = "admin@agendafacil.com";
    const validPassword = "admin123";
    
    // Verifica credenciais
    if (normalizedEmail === validEmail && normalizedPassword === validPassword) {
      try {
        Sessions.setAdmin(normalizedEmail);
        enterDashboard();
      } catch (error) {
        console.error("Erro ao criar sessão admin:", error);
        showAdminError(loginForm, "Erro ao processar login. Tente novamente.");
      }
    } else {
      showAdminError(loginForm, "Credenciais inválidas. Verifique e-mail e senha.");
    }
  });
  
  function showAdminError(form, message) {
    const alert = document.createElement("div");
    alert.className = "alert alert-danger mt-3";
    alert.textContent = message;
    form.appendChild(alert);
    alert.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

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

  let currentPatientId = null;
  let currentEditAppointmentId = null;

  function renderPatientList() {
    const patientList = document.getElementById("patient-list");
    const patientSearch = document.getElementById("patient-search");
    const patientCountBadge = document.getElementById("patient-count-badge");
    const patientEmptyList = document.getElementById("patient-empty-list");
    
    if (!patientList) return;
    const searchTerm = patientSearch?.value || "";
    const patients = Patients.search(searchTerm);
    
    if (patientCountBadge) {
      patientCountBadge.textContent = `${patients.length} pacientes cadastrados`;
    }
    
    if (!patients.length) {
      patientList.innerHTML = "";
      patientEmptyList?.classList.remove("d-none");
      return;
    }
    
    patientEmptyList?.classList.add("d-none");
    
    patientList.innerHTML = patients
      .map(
        (patient) => {
          const age = patient.birthDate ? 
            Math.floor((new Date() - new Date(patient.birthDate)) / (365.25 * 24 * 60 * 60 * 1000)) : '';
          
          return `
          <div class="card mb-3 border-0 shadow-sm">
            <div class="card-body">
              <div class="d-flex justify-content-between align-items-start">
                <div>
                  <h4 class="h6 mb-1">${patient.name}</h4>
                  <p class="mb-1 text-muted small">${patient.email}</p>
                  <p class="mb-0 text-muted small">${patient.phone}${age ? ` • ${age} anos` : ''}</p>
                </div>
                <div class="d-flex gap-1">
                  <button class="btn btn-sm btn-outline-primary" data-patient-action="edit" data-patient-id="${patient.id}">
                    Editar
                  </button>
                  <button class="btn btn-sm btn-outline-danger" data-patient-action="delete" data-patient-id="${patient.id}">
                    Excluir
                  </button>
                </div>
              </div>
              ${patient.address ? `<div class="mt-2 small text-muted">📍 ${patient.address}${patient.city ? `, ${patient.city}` : ''}</div>` : ''}
              ${patient.medicalNotes ? `<div class="mt-2 small"><strong>Obs. Médicas:</strong> ${patient.medicalNotes}</div>` : ''}
            </div>
          </div>
        `
        }
      )
      .join("");
  }

  function openPatientModal(patientId = null) {
    currentPatientId = patientId;
    const patientModal = document.getElementById("patientModal");
    const patientForm = document.getElementById("patient-form");
    const patientModalLabel = document.getElementById("patientModalLabel");
    const savePatientBtn = document.getElementById("save-patient-btn");
    
    if (patientId) {
      const patient = Patients.find(patientId);
      if (!patient) return;
      
      patientModalLabel.textContent = "Editar Paciente";
      savePatientBtn.textContent = "Atualizar Paciente";
      
      patientForm.name.value = patient.name;
      patientForm.email.value = patient.email;
      patientForm.phone.value = patient.phone;
      patientForm.birthDate.value = patient.birthDate;
      patientForm.gender.value = patient.gender;
      patientForm.address.value = patient.address;
      patientForm.city.value = patient.city;
      patientForm.zipCode.value = patient.zipCode;
      patientForm.medicalNotes.value = patient.medicalNotes;
    } else {
      patientModalLabel.textContent = "Novo Paciente";
      savePatientBtn.textContent = "Salvar Paciente";
      patientForm.reset();
    }
    
    if (patientModal && typeof bootstrap !== 'undefined') {
      const modal = bootstrap.Modal.getOrCreateInstance(patientModal);
      modal.show();
    }
  }

  function openEditAppointmentModal(appointmentId) {
    currentEditAppointmentId = appointmentId;
    const appointments = Storage.get();
    const appointment = appointments.find(item => item.id === appointmentId);
    if (!appointment) return;
    
    const modal = document.getElementById('editAppointmentModal');
    document.getElementById('edit-client-name').value = appointment.clientName;
    document.getElementById('edit-client-email').value = appointment.clientEmail;
    document.getElementById('edit-client-phone').value = appointment.clientPhone || '';
    document.getElementById('edit-appointment-date').value = appointment.date;
    document.getElementById('edit-appointment-time').value = appointment.time;
    document.getElementById('edit-appointment-notes').value = appointment.notes || '';
    
    if (modal && typeof bootstrap !== 'undefined') {
      const bootstrapModal = bootstrap.Modal.getOrCreateInstance(modal);
      bootstrapModal.show();
    }
  }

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
    } else if (action === "edit") {
      openEditAppointmentModal(id);
    }
  }
  
  // Event listeners para pacientes
  const addPatientBtn = document.getElementById("add-patient-btn");
  const patientForm = document.getElementById("patient-form");
  const patientSearch = document.getElementById("patient-search");
  const patientList = document.getElementById("patient-list");
  
  addPatientBtn?.addEventListener("click", () => {
    openPatientModal();
  });

  patientSearch?.addEventListener("input", renderPatientList);

  patientForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(patientForm);
    const patientData = {
      name: data.get("name"),
      email: data.get("email"), 
      phone: data.get("phone"),
      birthDate: data.get("birthDate"),
      gender: data.get("gender"),
      address: data.get("address"),
      city: data.get("city"),
      zipCode: data.get("zipCode"),
      medicalNotes: data.get("medicalNotes")
    };

    if (!patientData.name || !patientData.email || !patientData.phone) {
      alert("Por favor, preencha todos os campos obrigatórios (nome, email, telefone).");
      return;
    }

    const existingPatient = Patients.findByEmail(patientData.email);
    if (existingPatient && existingPatient.id !== currentPatientId) {
      alert("Já existe um paciente cadastrado com este email.");
      return;
    }

    if (currentPatientId) {
      Patients.update(currentPatientId, patientData);
    } else {
      Patients.create(patientData);
    }

    const patientModal = document.getElementById("patientModal");
    if (patientModal && typeof bootstrap !== 'undefined') {
      const modal = bootstrap.Modal.getInstance(patientModal);
      modal.hide();
    }

    renderPatientList();
  });

  patientList?.addEventListener("click", (event) => {
    const target = event.target.closest("button[data-patient-action]");
    if (!target) return;
    
    const action = target.dataset.patientAction;
    const patientId = target.dataset.patientId;
    
    if (action === "edit") {
      openPatientModal(patientId);
    } else if (action === "delete") {
      const patient = Patients.find(patientId);
      if (!patient) return;
      
      if (confirm(`Tem certeza que deseja excluir o paciente ${patient.name}?`)) {
        Patients.delete(patientId);
        renderPatientList();
      }
    }
  });
  
  // Event listener para editar agendamento
  const editAppointmentForm = document.getElementById("edit-appointment-form");
  editAppointmentForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const appointments = Storage.get();
    const appointment = appointments.find(item => item.id === currentEditAppointmentId);
    if (!appointment) return;
    
    appointment.date = document.getElementById('edit-appointment-date').value;
    appointment.time = document.getElementById('edit-appointment-time').value;
    appointment.notes = document.getElementById('edit-appointment-notes').value.trim();
    appointment.clientPhone = document.getElementById('edit-client-phone').value.trim();
    appointment.updatedAt = new Date().toISOString();
    
    Storage.upsert(appointment);
    
    const modal = document.getElementById('editAppointmentModal');
    if (modal && typeof bootstrap !== 'undefined') {
      const bootstrapModal = bootstrap.Modal.getInstance(modal);
      bootstrapModal.hide();
    }
    
    render();
    alert('Agendamento atualizado com sucesso!');
  });
  
  // Máscara de telefone no modal de paciente
  const patientPhoneInput = document.querySelector('#patient-form input[name="phone"]');
  if (patientPhoneInput) {
    patientPhoneInput.addEventListener('input', (event) => {
      event.target.value = Helpers.formatPhone(event.target.value);
    });
  }
  
  // Máscara de telefone no modal de editar agendamento
  const editPhoneInput = document.getElementById('edit-client-phone');
  if (editPhoneInput) {
    editPhoneInput.addEventListener('input', (event) => {
      event.target.value = Helpers.formatPhone(event.target.value);
    });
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
  
  console.log("initAdmin configurado com sucesso");
  } catch (error) {
    console.error("Erro ao inicializar admin:", error);
  }
}

// Inicialização quando o DOM estiver pronto
(function() {
  'use strict';
  
  function executeInitialization() {
    try {
      const page = document.body ? document.body.dataset.page : null;
      
      if (!page) {
        console.warn("Atributo data-page não encontrado no body");
        return;
      }
      
      console.log("Inicializando página:", page);
      
      switch (page) {
        case "home":
          if (typeof initHome === 'function') {
            initHome();
          } else {
            console.error("initHome não está definida");
          }
          break;
        case "login":
          if (typeof initLogin === 'function') {
            initLogin();
          } else {
            console.error("initLogin não está definida");
          }
          break;
        case "dashboard":
          if (typeof initDashboard === 'function') {
            initDashboard();
          } else {
            console.error("initDashboard não está definida");
          }
          break;
        case "admin":
          if (typeof initAdmin === 'function') {
            initAdmin();
          } else {
            console.error("initAdmin não está definida");
          }
          break;
        default:
          console.warn("Página não reconhecida:", page);
          break;
      }
      
      console.log("Página inicializada:", page);
    } catch (error) {
      console.error("Erro ao executar inicialização:", error);
      console.error("Stack trace:", error.stack);
      
      // Tenta mostrar erro ao usuário
      try {
        const errorMsg = document.createElement("div");
        errorMsg.className = "alert alert-danger m-3";
        errorMsg.innerHTML = `
          <strong>Erro ao carregar a página.</strong><br>
          <small>${error.message}</small><br>
          <button class="btn btn-sm btn-outline-danger mt-2" onclick="location.reload()">
            Recarregar Página
          </button>
        `;
        
        const main = document.querySelector('main') || document.body;
        if (main) {
          main.insertBefore(errorMsg, main.firstChild);
        }
      } catch (displayError) {
        console.error("Erro ao exibir mensagem de erro:", displayError);
      }
    }
  }
  
  // Aguarda o DOM estar completamente carregado
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', executeInitialization);
  } else {
    // DOM já está pronto, executa imediatamente
    executeInitialization();
  }
})();
