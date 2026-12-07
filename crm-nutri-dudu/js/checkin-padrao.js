// Envio automático padrão de check-in: todo cliente ativo que nunca teve envio programado
// ganha o padrão (definido em Check-ins), já valendo a partir de hoje. Quem teve o envio
// desligado de propósito não volta. Roda junto com as atualizações automáticas do sistema.
window.NutriDudu = window.NutriDudu || {};

NutriDudu.checkinPadrao = (function () {
  const PADRAO = { ativo: true, questionarioId: 'qs_semanal', modo: 'dias', dias: [1], hora: '18:00', prazoDias: 3 };
  const INTERVALO = 5 * 60 * 1000; // no máximo a cada 5 minutos
  let ultimaVez = 0;
  let rodando = null;

  const padraoDe = (doc) => ({ ...PADRAO, ...(doc?.envioPadrao || {}) });

  async function executar() {
    const { store, permissoes, checkin: C, utils } = NutriDudu;
    if (!permissoes.pode('verClinico')) return 0;
    const doc = await store.get('configuracoes', 'checkin');
    const pad = padraoDe(doc);
    if (!pad.ativo) return 0;
    const cfg = C.configuracao(doc || {});
    const q = cfg.questionarios.find((x) => x.id === pad.questionarioId && x.ativo !== false);
    if (!q) return 0;
    const hoje = utils.isoDia(new Date());
    // Quem ganhou o padrão para começar amanhã (regra antiga) e ainda não recebeu nada passa a valer hoje.
    const adiados = await store.list('pessoas', (p) => p.checkinProgramado?.padrao && p.checkinProgramado.ativo && !p.checkinProgramado.ultimoSlot && String(p.checkinProgramado.inicio || '') > hoje);
    for (const p of adiados) await store.update('pessoas', p.id, { checkinProgramado: { ...p.checkinProgramado, inicio: hoje } }, { silencioso: true });
    const novos = await store.list('pessoas', (p) => p.status === 'ativo' && !C.programacoes(p).length);
    if (!novos.length) return adiados.length;
    const prog = {
      ativo: true, pausado: false, questionarioId: pad.questionarioId, modo: pad.modo, dias: pad.dias, intervaloDias: pad.intervaloDias || 7,
      hora: pad.hora, prazoDias: pad.prazoDias, inicio: hoje, ultimoSlot: null, padrao: true,
    };
    for (const p of novos) {
      await store.update('pessoas', p.id, { checkinProgramado: prog }, { silencioso: true });
      await store.create('interacoes', {
        pessoaId: p.id, dataHora: new Date().toISOString(), tipo: 'nota', autor: 'sistema', automatico: true,
        descricao: `Envio automático de check-in ligado pelo padrão: ${q.titulo} · ${C.descreverProgramacao(prog)}.`,
      }, { silencioso: true });
    }
    return novos.length + adiados.length;
  }

  /** Aplica o padrão a quem ainda não tem envio (no máximo a cada 5 minutos). */
  function sincronizar({ forcar = false } = {}) {
    if (rodando) return rodando;
    if (!forcar && Date.now() - ultimaVez < INTERVALO) return Promise.resolve(0);
    ultimaVez = Date.now();
    rodando = executar().catch((erro) => { console.error('checkinPadrao', erro); return 0; }).finally(() => { rodando = null; });
    return rodando;
  }

  return { PADRAO, padraoDe, sincronizar };
})();
