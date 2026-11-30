
const conversa = document.getElementById("conversa");
const botaoVoz = document.getElementById("botaoVoz");
const statusEl = document.getElementById("status");
const instrucao = document.getElementById("instrucao");
const dica = document.getElementById("dica");

let tarefaPendente = null;
let tarefas = JSON.parse(localStorage.getItem("mam_tarefas") || "[]");
let reconhecimento = null;
let ouvindo = false;
let temporizador = null;

function salvar() {
  localStorage.setItem("mam_tarefas", JSON.stringify(tarefas));
}

function mensagem(texto, tipo) {
  const elemento = document.createElement("div");
  elemento.className = "mensagem " + tipo;
  elemento.textContent = texto;
  conversa.appendChild(elemento);
  conversa.scrollTop = conversa.scrollHeight;
}

function bip() {
  try {
    const audio = new (window.AudioContext || window.webkitAudioContext)();
    const oscilador = audio.createOscillator();
    const volume = audio.createGain();

    oscilador.connect(volume);
    volume.connect(audio.destination);
    oscilador.frequency.value = 880;
    volume.gain.value = 0.12;

    oscilador.start();
    oscilador.stop(audio.currentTime + 0.12);
    oscilador.onended = () => audio.close();
  } catch (e) {}
}

function falar(texto) {
  if (!("speechSynthesis" in window)) return;

  speechSynthesis.cancel();

  const voz = new SpeechSynthesisUtterance(texto);
  voz.lang = "pt-BR";
  voz.rate = 0.92;
  voz.pitch = 1.08;

  speechSynthesis.speak(voz);
}

function responder(texto) {
  mensagem(texto, "recebida");
  falar(texto);
}

function normalizar(texto) {
  return texto.toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function agendar(nome, minutos) {
  const tarefa = {
    id: Date.now() + Math.random(),
    nome,
    quando: Date.now() + minutos * 60000,
    concluida: false,
    avisada: false
  };

  tarefas.push(tarefa);
  salvar();

  responder(`Combinado, mamãe! ❤️ Vou lembrar você daqui a ${minutos} minutos.`);

  programarAviso(tarefa);
}

function programarAviso(tarefa) {
  const tempo = tarefa.quando - Date.now();

  if (tempo <= 0 || tarefa.concluida || tarefa.avisada) return;

  clearTimeout(temporizador);

  temporizador = setTimeout(() => {
    tarefa.avisada = true;
    salvar();

    const texto = `Oiiiiiiii, mamãe! ❤️ Está na hora de lembrar: ${tarefa.nome}. Deu tudo certo?`;

    responder(texto);

    if ("Notification" in window && Notification.permission === "granted") {
      new Notification("Oiiiiiiii, mamãe! ❤️", {
        body: `Está na hora: ${tarefa.nome}`
      });
    }

    tarefaPendente = {
      tipo: "confirmacao",
      id: tarefa.id
    };
  }, tempo);
}

function listarTarefas() {
  const pendentes = tarefas.filter(t => !t.concluida);

  if (!pendentes.length) {
    responder("Você não tem lembretes pendentes, mamãe! ❤️");
    return;
  }

  const lista = pendentes.map(t => {
    return `${t.nome} — ${new Date(t.quando).toLocaleString("pt-BR")}`;
  }).join("\n");

  responder("Estes são seus lembretes:\n" + lista);
}

function processar(texto) {
  texto = texto.trim();
  if (!texto) return;

  mensagem(texto, "enviada");

  const t = normalizar(texto);

  if (tarefaPendente?.tipo === "confirmacao") {
    const tarefa = tarefas.find(x => x.id === tarefaPendente.id);

    if (/sim|deu certo|consegui|feito|pronto/.test(t)) {
      if (tarefa) tarefa.concluida = true;
      salvar();
      tarefaPendente = null;
      responder("Que bom, mamãe! ❤️ Marquei seu lembrete como concluído.");
      return;
    }

    if (/nao|ainda nao|depois/.test(t)) {
      tarefaPendente = { tipo: "repetir", id: tarefa?.id };
      responder("Tudo bem, mamãe! Quer que eu lembre novamente em 20 minutos?");
      return;
    }
  }

  if (tarefaPendente?.tipo === "repetir") {
    if (/sim|quero|pode/.test(t)) {
      const tarefa = tarefas.find(x => x.id === tarefaPendente.id);
      tarefaPendente = null;

      if (tarefa) agendar(tarefa.nome, 20);
      return;
    }

    if (/nao|não/.test(t)) {
      tarefaPendente = null;
      responder("Tudo bem, mamãe! ❤️");
      return;
    }
  }

  if (tarefaPendente?.tipo === "horario") {
    let minutos = null;

    if (t.includes("agora")) {
      minutos = 20;
    } else {
      const numero = t.match(/(\d+)\s*(minuto|minutos|hora|horas)/);

      if (numero) {
        minutos = Number(numero[1]);
        if (numero[2].startsWith("hora")) minutos *= 60;
      } else if (t.includes("amanha")) {
        minutos = 1440;
      }
    }

    if (minutos && minutos > 0) {
      const nome = tarefaPendente.nome;
      tarefaPendente = null;
      agendar(nome, minutos);
      return;
    }

    responder("Me diga quando quer que eu lembre, por exemplo: daqui a 20 minutos.");
    return;
  }

  if (/minhas tarefas|meus lembretes|o que tenho/.test(t)) {
    listarTarefas();
    return;
  }

  if (/obrigada|obrigado/.test(t)) {
    responder("Por nada, mamãe! Estou sempre aqui. ❤️");
    return;
  }

  const pareceTarefa = /\b(vou|preciso|tenho que|lembrar|lembre|me lembra|não posso esquecer|nao posso esquecer)\b/.test(t);

  if (pareceTarefa) {
    tarefaPendente = {
      tipo: "horario",
      nome: texto
    };

    responder("Claro, mamãe! Quando você quer que eu lembre você disso?");
    return;
  }

  responder("Estou ouvindo, mamãe! ❤️ Se quiser criar um lembrete, me conte o que precisa fazer.");
}

// Reconhecimento de voz
const Reconhecimento = window.SpeechRecognition || window.webkitSpeechRecognition;

if (Reconhecimento) {
  reconhecimento = new Reconhecimento();
  reconhecimento.lang = "pt-BR";
  reconhecimento.continuous = false;
  reconhecimento.interimResults = false;

  reconhecimento.onresult = evento => {
    const texto = evento.results[0][0].transcript;
    processar(texto);
  };

  reconhecimento.onerror = evento => {
    if (evento.error !== "no-speech" && evento.error !== "aborted") {
      responder("Não consegui ouvir, mamãe. Pode tentar novamente?");
    }
  };

  reconhecimento.onend = () => {
    ouvindo = false;
    botaoVoz.classList.remove("ouvindo");
    botaoVoz.querySelector("span").textContent = "🎙️";
    instrucao.textContent = "SEGURE PARA FALAR";
    dica.textContent = "Solte quando terminar de falar";
    statusEl.textContent = "Estou aqui com você ❤️";
  };
} else {
  dica.textContent = "Voz não suportada neste navegador. Tente usar o Safari ou Chrome.";
}

function iniciarVoz(evento) {
  if (evento.cancelable) evento.preventDefault();

  if (!reconhecimento || ouvindo) return;

  ouvindo = true;
  botaoVoz.classList.add("ouvindo");
  botaoVoz.querySelector("span").textContent = "🔴";
  instrucao.textContent = "ESTOU OUVINDO...";
  dica.textContent = "Fale naturalmente, mamãe";
  statusEl.textContent = "Estou ouvindo você...";

  try {
    reconhecimento.start();
  } catch (e) {
    ouvindo = false;
    statusEl.textContent = "Toque novamente para falar";
  }
}

function finalizarVoz(evento) {
  if (evento.cancelable) evento.preventDefault();

  if (!ouvindo) return;

  bip();
  dica.textContent = "Preparando sua resposta...";

  try {
    reconhecimento.stop();
  } catch (e) {}
}

botaoVoz.addEventListener("pointerdown", iniciarVoz);
botaoVoz.addEventListener("pointerup", finalizarVoz);
botaoVoz.addEventListener("pointercancel", finalizarVoz);
botaoVoz.addEventListener("contextmenu", e => e.preventDefault());

document.getElementById("verTarefas").addEventListener("click", listarTarefas);

document.getElementById("voltarInicio").addEventListener("click", () => {
  window.scrollTo({ top: 0, behavior: "smooth" });
});

// Notificações do navegador: dependem da permissão e do suporte do dispositivo.
if ("Notification" in window && Notification.permission === "default") {
  Notification.requestPermission().catch(() => {});
}

// Recuperar lembretes salvos
tarefas.forEach(tarefa => {
  if (!tarefa.concluida && !tarefa.avisada) {
    if (tarefa.quando <= Date.now()) {
      tarefa.avisada = true;
      salvar();
      responder(`Oiiiiiiii, mamãe! ❤️ Você tinha um lembrete: ${tarefa.nome}. Deu tudo certo?`);
      tarefaPendente = { tipo: "confirmacao", id: tarefa.id };
    } else {
      programarAviso(tarefa);
    }
  }
});

if ("serviceWorker" in navigator && location.protocol === "https:") {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
