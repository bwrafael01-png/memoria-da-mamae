
const conversa = document.getElementById("conversa");
const campo = document.getElementById("texto");
const botaoEnviar = document.getElementById("enviar");
const botaoMic = document.getElementById("microfone");
const statusEl = document.getElementById("status");

let tarefaPendente = null;
let tarefas = JSON.parse(localStorage.getItem("mam_tarefas") || "[]");
let temporizadores = [];

function horaAtual() {
  return new Date().toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit"
  });
}

function salvarTarefas() {
  localStorage.setItem("mam_tarefas", JSON.stringify(tarefas));
}

function adicionarMensagem(texto, tipo) {
  const msg = document.createElement("div");
  msg.className = "mensagem " + tipo;
  msg.appendChild(document.createTextNode(texto));

  const hora = document.createElement("span");
  hora.className = "hora";
  hora.textContent = horaAtual();
  msg.appendChild(hora);

  conversa.appendChild(msg);
  conversa.scrollTop = conversa.scrollHeight;
}

function falar(texto) {
  if (!("speechSynthesis" in window)) return;

  window.speechSynthesis.cancel();

  const fala = new SpeechSynthesisUtterance(texto);
  fala.lang = "pt-BR";
  fala.rate = 0.95;
  fala.pitch = 1;
  window.speechSynthesis.speak(fala);
}

function responder(texto) {
  adicionarMensagem(texto, "recebida");
  falar(texto);
}

function normalizar(texto) {
  return texto.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function mostrarTarefas() {
  const pendentes = tarefas.filter(t => !t.concluida);

  if (!pendentes.length) {
    responder("Você não tem lembretes pendentes no momento. ❤️");
    return;
  }

  const lista = pendentes.map((t, i) => {
    return `${i + 1}. ${t.nome} — ${new Date(t.quando).toLocaleString("pt-BR")}`;
  }).join("\n");

  responder("Estas são suas tarefas pendentes:\n" + lista);
}

function agendarTarefa(nome, minutos) {
  const quando = Date.now() + minutos * 60000;

  const tarefa = {
    id: Date.now() + Math.random(),
    nome,
    quando,
    concluida: false,
    avisada: false
  };

  tarefas.push(tarefa);
  salvarTarefas();

  responder(`Combinado! ❤️ Vou lembrar você de ${nome} daqui a ${minutos} minutos.`);

  programarAviso(tarefa);
}

function programarAviso(tarefa) {
  const atraso = tarefa.quando - Date.now();

  if (atraso <= 0 || tarefa.concluida || tarefa.avisada) return;

  const timer = setTimeout(() => {
    tarefa.avisada = true;
    salvarTarefas();

    const mensagem = `Mamãe, está na hora de lembrar: ${tarefa.nome}. Deu tudo certo?`;
    responder(mensagem);

    if ("Notification" in window && Notification.permission === "granted") {
      new Notification("A Memória da Mamãe ❤️", {
        body: `Está na hora de: ${tarefa.nome}`
      });
    }

    tarefaPendente = {
      tipo: "confirmacao",
      tarefaId: tarefa.id
    };
  }, atraso);

  temporizadores.push(timer);
}

function restaurarAvisos() {
  tarefas.forEach(tarefa => {
    if (!tarefa.concluida && !tarefa.avisada) {
      if (tarefa.quando <= Date.now()) {
        tarefa.avisada = true;
        salvarTarefas();
        responder(`Mamãe, você tinha um lembrete: ${tarefa.nome}. Deu tudo certo?`);
        tarefaPendente = {
          tipo: "confirmacao",
          tarefaId: tarefa.id
        };
      } else {
        programarAviso(tarefa);
      }
    }
  });
}

function processarMensagem(textoOriginal) {
  const texto = textoOriginal.trim();
  if (!texto) return;

  adicionarMensagem(texto, "enviada");

  const t = normalizar(texto);

  // Resposta sobre uma tarefa que acabou de ser lembrada
  if (tarefaPendente && tarefaPendente.tipo === "confirmacao") {
    const tarefa = tarefas.find(x => x.id === tarefaPendente.tarefaId);

    if (t.includes("sim") || t.includes("deu certo") || t.includes("consegui") || t.includes("feito")) {
      if (tarefa) {
        tarefa.concluida = true;
        salvarTarefas();
      }
      tarefaPendente = null;
      responder("Que bom, mamãe! ❤️ Marquei essa tarefa como concluída.");
      return;
    }

    if (t.includes("nao") || t.includes("ainda nao") || t.includes("depois")) {
      tarefaPendente = null;
      responder("Tudo bem! Você quer que eu lembre novamente daqui a 20 minutos?");
      tarefaPendente = {
        tipo: "repetir",
        tarefaId: tarefa ? tarefa.id : null
      };
      return;
    }
  }

  // A pessoa quer repetir um lembrete
  if (tarefaPendente && tarefaPendente.tipo === "repetir") {
    if (t.includes("sim") || t.includes("quero") || t.includes("pode")) {
      const tarefa = tarefas.find(x => x.id === tarefaPendente.tarefaId);
      tarefaPendente = null;
      if (tarefa) agendarTarefa(tarefa.nome, 20);
      else responder("Claro! Me diga qual tarefa você quer lembrar.");
      return;
    }

    if (t.includes("nao") || t.includes("não")) {
      tarefaPendente = null;
      responder("Tudo bem, mamãe. Quando precisar, é só me chamar.");
      return;
    }
  }

  // A pessoa está dizendo quando quer ser lembrada
  if (tarefaPendente && tarefaPendente.tipo === "horario") {
    let minutos = null;

    if (t.includes("agora") || t.includes("ja") || t.includes("já")) {
      minutos = 20;
    } else {
      const numero = t.match(/(\d+)\s*(minuto|minutos|hora|horas)/);
      if (numero) {
        minutos = Number(numero[1]);
        if (numero[2].startsWith("hora")) minutos *= 60;
      }
    }

    if (minutos && minutos > 0) {
      const nome = tarefaPendente.nome;
      tarefaPendente = null;
      agendarTarefa(nome, minutos);
      return;
    }

    if (t.includes("amanha") || t.includes("amanhã")) {
      const nome = tarefaPendente.nome;
      tarefaPendente = null;
      agendarTarefa(nome, 24 * 60);
      return;
    }

    responder("Pode me dizer um horário? Por exemplo: agora, daqui a 10 minutos ou daqui a 1 hora.");
    return;
  }

  // Consultar tarefas
  if (t.includes("minhas tarefas") || t.includes("o que tenho") || t.includes("meus lembretes")) {
    mostrarTarefas();
    return;
  }

  // Identificar uma nova tarefa
  const pareceTarefa =
    /\b(vou|preciso|tenho que|não posso esquecer|nao posso esquecer|lembrar|lembre|me lembra)\b/.test(t);

  if (pareceTarefa) {
    let nome = texto
      .replace(/^(eu\s+)?(vou|preciso|tenho que|não posso esquecer|nao posso esquecer|lembrar|lembre|me lembra)\s*/i, "")
      .trim();

    if (!nome) nome = texto;

    tarefaPendente = {
      tipo: "horario",
      nome
    };

    responder("Claro, mamãe! Quando você quer que eu lembre você disso?");
    return;
  }

  if (t.includes("obrigada") || t.includes("obrigado")) {
    responder("Por nada, mamãe! Estou sempre aqui para ajudar. ❤️");
    return;
  }

  responder("Entendi, mamãe. Se quiser guardar um lembrete, pode dizer, por exemplo: vou ao mercado comprar hambúrguer.");
}

function enviarMensagem() {
  const texto = campo.value.trim();
  if (!texto) return;

  campo.value = "";
  processarMensagem(texto);
}

botaoEnviar.addEventListener("click", enviarMensagem);

campo.addEventListener("keydown", evento => {
  if (evento.key === "Enter") enviarMensagem();
});

document.querySelectorAll(".atalhos button").forEach(botao => {
  botao.addEventListener("click", () => {
    processarMensagem(botao.dataset.text);
  });
});

// Reconhecimento de voz do navegador
const Reconhecimento = window.SpeechRecognition || window.webkitSpeechRecognition;

if (Reconhecimento) {
  const reconhecimento = new Reconhecimento();
  reconhecimento.lang = "pt-BR";
  reconhecimento.continuous = false;
  reconhecimento.interimResults = false;

  botaoMic.addEventListener("click", () => {
    try {
      reconhecimento.start();
      statusEl.textContent = "Estou ouvindo...";
      botaoMic.textContent = "🔴";
    } catch (erro) {
      statusEl.textContent = "Tente tocar no microfone novamente";
    }
  });

  reconhecimento.onresult = evento => {
    const texto = evento.results[0][0].transcript;
    statusEl.textContent = "Sua companheira de lembranças";
    botaoMic.textContent = "🎙️";
    processarMensagem(texto);
  };

  reconhecimento.onerror = () => {
    statusEl.textContent = "Não consegui ouvir. Tente novamente.";
    botaoMic.textContent = "🎙️";
  };

  reconhecimento.onend = () => {
    statusEl.textContent = "Sua companheira de lembranças";
    botaoMic.textContent = "🎙️";
  };
} else {
  botaoMic.addEventListener("click", () => {
    responder("O reconhecimento de voz não está disponível neste navegador. Você pode digitar sua mensagem.");
  });
}

// Pedir autorização para notificações
if ("Notification" in window && Notification.permission === "default") {
  Notification.requestPermission().catch(() => {});
}

// Limpar apenas as mensagens da tela
document.getElementById("limpar").addEventListener("click", () => {
  if (confirm("Deseja apagar as mensagens desta conversa?")) {
    conversa.innerHTML = '<div class="data">Hoje</div>';
    responder("Conversa limpa! Seus lembretes continuam guardados. ❤️");
  }
});

// Salvar mensagens e lembretes localmente
restaurarAvisos();

// Preparar funcionamento offline
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      statusEl.textContent = "Modo offline não foi ativado";
    });
  });
}
