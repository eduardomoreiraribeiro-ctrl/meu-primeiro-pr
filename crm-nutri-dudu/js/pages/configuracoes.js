window.NutriDudu = window.NutriDudu || {};
NutriDudu.pages = NutriDudu.pages || {};

NutriDudu.pages.configuracoes = (function () {
  const CORES_SUGERIDAS = ['#16a34a', '#2563eb', '#9333ea', '#db2777', '#ea580c', '#0891b2', '#4d7c0f', '#b45309'];
  // Ordem de exibição: segunda a domingo.
  const ORDEM_DIAS = [1, 2, 3, 4, 5, 6, 0];
  const HORA_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

  const minutos = (hhmm) => {
    const [h, m] = hhmm.split(':').map(Number);
    return h * 60 + m;
  };

  // ---------------- Profissionais ----------------

  function validarProfissional(dados, profissionais) {
    const { utils } = NutriDudu;
    const erros = {};
    if (!dados.nome) erros.nome = 'Informe o nome.';
    else if (profissionais.some((p) => p.id !== dados.id && utils.normalizar(p.nome) === utils.normalizar(dados.nome))) {
      erros.nome = 'Já existe um profissional com esse nome.';
    }
    if (!dados.registro) erros.registro = 'Informe o registro profissional (CRN).';
    if (!/^#[0-9a-f]{6}$/i.test(dados.cor)) erros.cor = 'Escolha uma cor.';
    if (!['admin', 'profissional'].includes(dados.perfil)) erros.perfil = 'Escolha o perfil de acesso.';
    if (dados.linkOnline && !/^https:\/\/\S+\.\S+$/.test(dados.linkOnline)) erros.linkOnline = 'Cole o link completo, começando com https://';

    // A clínica nunca pode ficar sem um administrador ativo.
    const outrosAdmins = profissionais.filter((p) => p.id !== dados.id && p.ativo && p.perfil === 'admin');
    if (dados.id && !outrosAdmins.length && dados.perfil !== 'admin') {
      erros.perfil = 'Este é o único administrador ativo. Defina outro administrador antes de mudar o perfil.';
    }
    return erros;
  }

  function abrirProfissional(prof, profissionais, servicos) {
    const { form: f, modal, store, ui, utils } = NutriDudu;
    const novo = !prof;
    const corLivre = CORES_SUGERIDAS.find((c) => !profissionais.some((p) => p.cor === c)) || CORES_SUGERIDAS[0];
    const p = prof || { nome: '', registro: 'Nutricionista — CRN ', cor: corLivre, perfil: 'profissional', ativo: true };
    const realiza = servicos.filter((s) => prof && s.profissionalIds.includes(prof.id)).map((s) => s.nome);

    const corpo = `
      ${f.texto('nome', 'Nome', p.nome, { obrigatorio: true, placeholder: 'Ex.: Dra. Ana Lima' })}
      ${f.texto('registro', 'Registro profissional', p.registro, { obrigatorio: true, placeholder: 'Nutricionista — CRN-3 00000' })}
      <div class="grade-2">
        ${f.selecao('perfil', 'Perfil de acesso', [['profissional', 'Profissional'], ['admin', 'Administrador']], p.perfil, {
          ajuda: 'O administrador configura serviços, preços, profissionais e o agente.',
        })}
        <div class="campo">
          <label for="f-cor">Cor na agenda <span class="obrigatorio" aria-hidden="true">*</span></label>
          <div class="cores">
            <input id="f-cor" name="cor" type="color" value="${utils.escapeHtml(p.cor)}">
            ${CORES_SUGERIDAS.map((c) => `<button type="button" class="cor-amostra" style="background:${c}" data-cor="${c}" aria-label="Usar a cor ${c}"></button>`).join('')}
          </div>
          <p class="campo-erro" data-erro-para="cor" role="alert"></p>
        </div>
      </div>
      ${f.texto('linkOnline', 'Link da sala de vídeo (consulta online)', p.linkOnline || '', {
        tipo: 'url', placeholder: 'https://meet.google.com/…',
        ajuda: 'Um link fixo de videochamada (Google Meet, Zoom…). O assistente e o lembrete enviam este link nas consultas online.',
      })}
      ${novo ? '' : `<p class="campo-ajuda">Serviços que realiza: ${utils.escapeHtml(realiza.join(', ') || 'nenhum')}. Para mudar, edite cada serviço em Serviços.</p>`}
    `;

    modal.formulario({
      titulo: novo ? 'Novo profissional' : `Editar ${p.nome}`,
      corpo,
      textoSalvar: novo ? 'Cadastrar profissional' : 'Salvar alterações',
      ler: (form) => ({
        id: prof?.id,
        nome: f.valor(form, 'nome'),
        registro: f.valor(form, 'registro'),
        cor: f.valor(form, 'cor'),
        perfil: f.valor(form, 'perfil'),
        linkOnline: f.valor(form, 'linkOnline'),
      }),
      validar: (dados) => validarProfissional(dados, profissionais),
      salvar: async ({ id, ...campos }) => {
        if (novo) await store.create('profissionais', { ...campos, ativo: true });
        else await store.update('profissionais', id, campos);
        ui.toast(novo ? 'Profissional cadastrado. Agora defina os horários de atendimento.' : 'Profissional atualizado.');
      },
      aoAbrir: (form) => {
        form.querySelectorAll('[data-cor]').forEach((b) => b.addEventListener('click', () => {
          form.elements.cor.value = b.dataset.cor;
        }));
      },
    });
  }

  async function alternarProfissional(prof, profissionais, consultas) {
    const { store, ui, modal } = NutriDudu;
    if (prof.ativo) {
      const ativos = profissionais.filter((p) => p.ativo);
      if (ativos.length === 1) {
        ui.toast('A clínica precisa de pelo menos um profissional ativo.', 'info');
        return;
      }
      if (prof.perfil === 'admin' && !ativos.some((p) => p.id !== prof.id && p.perfil === 'admin')) {
        ui.toast('Este é o único administrador ativo. Defina outro administrador antes.', 'info');
        return;
      }
      const futuras = consultas.filter((c) => c.profissionalId === prof.id &&
        ['agendada', 'confirmada'].includes(c.status) && new Date(c.inicio) >= new Date()).length;
      const ok = await modal.confirmar({
        titulo: `Desativar ${prof.nome}?`,
        mensagem: `A agenda deixa de oferecer horários com este profissional. O histórico continua guardado.${futuras ? ` Atenção: há ${futuras} consulta(s) futura(s) marcada(s) com ele(a) — remarque-as.` : ''}`,
        textoConfirmar: 'Desativar',
      });
      if (!ok) return;
    }
    await store.update('profissionais', prof.id, { ativo: !prof.ativo });
    ui.toast(prof.ativo ? 'Profissional desativado.' : 'Profissional reativado.');
  }

  // ---------------- Horários de atendimento ----------------

  function linhaPeriodo(periodo = { inicio: '', fim: '', modalidade: 'ambos' }) {
    const { config, utils } = NutriDudu;
    return `
      <div class="periodo">
        <input type="time" data-campo="inicio" value="${utils.escapeHtml(periodo.inicio)}" aria-label="Início" step="300">
        <span class="muted small">às</span>
        <input type="time" data-campo="fim" value="${utils.escapeHtml(periodo.fim)}" aria-label="Fim" step="300">
        <select data-campo="modalidade" aria-label="Modalidade">
          ${Object.entries(config.MODALIDADES).map(([v, r]) => `<option value="${v}"${v === periodo.modalidade ? ' selected' : ''}>${utils.escapeHtml(r)}</option>`).join('')}
        </select>
        <button type="button" class="btn-icone" data-remover aria-label="Remover período">×</button>
      </div>`;
  }

  /** Lê os períodos do editor: [{ diaSemana, inicio, fim, modalidade }]. */
  function lerHorarios(form) {
    const periodos = [];
    form.querySelectorAll('[data-dia]').forEach((dia) => {
      dia.querySelectorAll('.periodo').forEach((linha) => {
        const campo = (nome) => linha.querySelector(`[data-campo="${nome}"]`).value.trim();
        periodos.push({ diaSemana: Number(dia.dataset.dia), inicio: campo('inicio'), fim: campo('fim'), modalidade: campo('modalidade') });
      });
    });
    return periodos;
  }

  function validarHorarios(periodos) {
    const { DIAS_SEMANA } = NutriDudu.config;
    const problemas = [];
    ORDEM_DIAS.forEach((d) => {
      const doDia = periodos.filter((p) => p.diaSemana === d);
      doDia.forEach((p) => {
        if (!HORA_RE.test(p.inicio) || !HORA_RE.test(p.fim)) problemas.push(`${DIAS_SEMANA[d]}: preencha o início e o fim de cada período.`);
        else if (minutos(p.fim) <= minutos(p.inicio)) problemas.push(`${DIAS_SEMANA[d]}: o período ${p.inicio}–${p.fim} termina antes de começar.`);
      });
      const validos = doDia.filter((p) => HORA_RE.test(p.inicio) && HORA_RE.test(p.fim)).sort((a, b) => minutos(a.inicio) - minutos(b.inicio));
      for (let i = 1; i < validos.length; i++) {
        if (minutos(validos[i].inicio) < minutos(validos[i - 1].fim)) {
          problemas.push(`${DIAS_SEMANA[d]}: os períodos ${validos[i - 1].inicio}–${validos[i - 1].fim} e ${validos[i].inicio}–${validos[i].fim} se sobrepõem.`);
        }
      }
    });
    return problemas.length ? { _geral: [...new Set(problemas)].join(' ') } : {};
  }

  function abrirHorarios(prof, horarios) {
    const { config, modal, store, ui, utils } = NutriDudu;
    const seus = horarios.filter((h) => h.profissionalId === prof.id);

    const corpo = `
      <p class="campo-ajuda">Defina os períodos em que ${utils.escapeHtml(prof.nome)} atende. Dias sem período ficam fechados na agenda. O agente do WhatsApp só oferece horários dentro destes períodos.</p>
      <div class="horarios-editor">
        ${ORDEM_DIAS.map((d) => `
          <div class="dia-horario" data-dia="${d}">
            <span class="dia-nome">${config.DIAS_SEMANA[d]}</span>
            <div class="periodos">
              ${seus.filter((h) => h.diaSemana === d).sort((a, b) => a.inicio.localeCompare(b.inicio)).map(linhaPeriodo).join('')}
            </div>
            <button type="button" class="btn-link" data-adicionar>+ período</button>
          </div>`).join('')}
      </div>`;

    modal.formulario({
      titulo: `Horários de ${prof.nome}`,
      corpo,
      largo: true,
      ler: lerHorarios,
      validar: validarHorarios,
      salvar: async (periodos) => {
        await store.substituir('horarios', (h) => h.profissionalId === prof.id,
          periodos.map((p) => ({ ...p, profissionalId: prof.id })));
        ui.toast('Horários de atendimento salvos.');
      },
      aoAbrir: (form) => {
        form.addEventListener('click', (e) => {
          const adicionar = e.target.closest('[data-adicionar]');
          if (adicionar) {
            const lista = adicionar.closest('[data-dia]').querySelector('.periodos');
            // Sugere o período seguinte ao último do dia.
            const ultimo = [...lista.querySelectorAll('[data-campo="fim"]')].pop()?.value;
            const sugestao = ultimo ? { inicio: ultimo < '14:00' ? '14:00' : ultimo, fim: '18:00', modalidade: 'ambos' } : { inicio: '08:00', fim: '12:00', modalidade: 'ambos' };
            lista.insertAdjacentHTML('beforeend', linhaPeriodo(sugestao));
            lista.lastElementChild.querySelector('input').focus();
          }
          const remover = e.target.closest('[data-remover]');
          if (remover) remover.closest('.periodo').remove();
        });
      },
    });
  }

  // ---------------- Bloqueios ----------------

  function descreverBloqueio(b) {
    return descreverPeriodo(b) + (b.soPresencial ? ' · só presencial (online liberado)' : '');
  }

  function descreverPeriodo(b) {
    const { utils } = NutriDudu;
    if (b.diaInteiro) {
      const ini = utils.data(b.inicio);
      const fim = utils.data(b.fim);
      return ini === fim ? `${ini}, dia inteiro` : `${ini} a ${fim}, dias inteiros`;
    }
    const mesmoDia = utils.isoDia(b.inicio) === utils.isoDia(b.fim);
    return mesmoDia
      ? `${utils.data(b.inicio)}, ${utils.hora(b.inicio)}–${utils.hora(b.fim)}`
      : `${utils.data(b.inicio)} ${utils.hora(b.inicio)} a ${utils.data(b.fim)} ${utils.hora(b.fim)}`;
  }

  function lerBloqueio(form) {
    const f = NutriDudu.form;
    const diaInteiro = f.marcado(form, 'diaInteiro');
    const dataInicio = f.valor(form, 'dataInicio');
    const dataFim = f.valor(form, 'dataFim') || dataInicio;
    const horaInicio = diaInteiro ? '00:00' : f.valor(form, 'horaInicio');
    const horaFim = diaInteiro ? '23:59' : f.valor(form, 'horaFim');
    const quando = (d, h) => (d && HORA_RE.test(h) ? new Date(`${d}T${h}`) : null);
    return {
      profissionalId: f.valor(form, 'profissionalId') || null,
      motivo: f.valor(form, 'motivo'),
      soPresencial: f.valor(form, 'vale') === 'presencial',
      diaInteiro,
      dataInicio, dataFim, horaInicio, horaFim,
      inicio: quando(dataInicio, horaInicio),
      fim: quando(dataFim, horaFim),
    };
  }

  function validarBloqueio(d) {
    const erros = {};
    if (!d.dataInicio) erros.dataInicio = 'Informe a data.';
    if (!d.diaInteiro && !HORA_RE.test(d.horaInicio)) erros.horaInicio = 'Informe a hora de início.';
    if (!d.diaInteiro && !HORA_RE.test(d.horaFim)) erros.horaFim = 'Informe a hora de fim.';
    if (d.inicio && d.fim && d.fim <= d.inicio) erros.dataFim = 'O fim precisa ser depois do início.';
    else if (d.fim && d.fim <= new Date()) erros.dataFim = 'Esse período já passou. Bloqueios servem para horários futuros.';
    if (!d.motivo) erros.motivo = 'Informe o motivo (ex.: férias, feriado, curso).';
    return erros;
  }

  function abrirBloqueio(profissionais, consultas) {
    const { form: f, modal, store, ui, utils, permissoes } = NutriDudu;
    const opcoes = [
      ...(permissoes.podeEditarBloqueios(null) ? [['', 'Clínica toda']] : []),
      ...profissionais.filter((p) => p.ativo && permissoes.podeEditarBloqueios(p.id)).map((p) => [p.id, p.nome]),
    ];
    const hoje = utils.isoDia(new Date());

    const corpo = `
      ${f.selecao('profissionalId', 'Agenda bloqueada', opcoes, opcoes[0]?.[0] ?? '')}
      ${f.texto('motivo', 'Motivo', '', { obrigatorio: true, placeholder: 'Ex.: Férias, Feriado, Curso' })}
      ${f.selecao('vale', 'Vale para', { tudo: 'Presencial e online', presencial: 'Só presencial (online continua liberado)' }, 'tudo')}
      ${f.chave('diaInteiro', 'Dia inteiro', true)}
      <div class="grade-2">
        ${f.texto('dataInicio', 'De', hoje, { tipo: 'date', obrigatorio: true })}
        ${f.texto('dataFim', 'Até', hoje, { tipo: 'date' })}
        ${f.texto('horaInicio', 'Hora de início', '08:00', { tipo: 'time', classe: 'so-com-hora' })}
        ${f.texto('horaFim', 'Hora de fim', '12:00', { tipo: 'time', classe: 'so-com-hora' })}
      </div>
      <p class="alerta alerta-aviso" data-conflitos hidden></p>
    `;

    modal.formulario({
      titulo: 'Novo bloqueio na agenda',
      corpo,
      textoSalvar: 'Bloquear',
      ler: lerBloqueio,
      validar: validarBloqueio,
      salvar: async (d) => {
        await store.create('bloqueios', {
          profissionalId: d.profissionalId,
          inicio: d.inicio.toISOString(),
          fim: d.fim.toISOString(),
          diaInteiro: d.diaInteiro,
          motivo: d.motivo,
          soPresencial: d.soPresencial,
        });
        ui.toast('Bloqueio criado.');
      },
      aoAbrir: (form) => {
        const aviso = form.querySelector('[data-conflitos]');
        const atualizar = () => {
          const d = lerBloqueio(form);
          form.querySelectorAll('.so-com-hora').forEach((el) => { el.hidden = d.diaInteiro; });
          // Mantém o "até" depois do "de".
          if (form.elements.dataFim.value < form.elements.dataInicio.value) form.elements.dataFim.value = form.elements.dataInicio.value;

          const conflitos = d.inicio && d.fim && d.fim > d.inicio
            ? consultas.filter((c) => ['agendada', 'confirmada'].includes(c.status) &&
                (!d.profissionalId || c.profissionalId === d.profissionalId) &&
                new Date(c.inicio) < d.fim && new Date(c.fim) > d.inicio).length
            : 0;
          aviso.hidden = !conflitos;
          aviso.textContent = conflitos
            ? `Atenção: há ${conflitos} consulta(s) marcada(s) nesse intervalo. Elas não são remarcadas automaticamente — avise os pacientes.`
            : '';
        };
        form.addEventListener('input', atualizar);
        form.addEventListener('change', atualizar);
        atualizar();
      },
    });
  }

  async function excluirBloqueio(b) {
    const { modal, store, ui } = NutriDudu;
    const ok = await modal.confirmar({
      titulo: 'Remover bloqueio?',
      mensagem: `"${b.motivo}" (${descreverBloqueio(b)}). Os horários voltam a ficar livres na agenda.`,
      textoConfirmar: 'Remover',
      perigo: true,
    });
    if (!ok) return;
    await store.remove('bloqueios', b.id);
    ui.toast('Bloqueio removido.');
  }

  // ---------------- Regras gerais ----------------

  function abrirRegras(geral) {
    const { form: f, modal, store, ui } = NutriDudu;
    const corpo = `
      ${f.texto('nomeClinica', 'Nome do consultório (como os pacientes veem)', geral.nomeClinica || '', {
        obrigatorio: true, placeholder: 'Ex.: Nutricionista Eduardo Ribeiro',
        ajuda: 'Aparece no WhatsApp ("Assistente …"), na página de agendamento, na pré-anamnese e na política de privacidade.',
      })}
      ${f.texto('diasRetornoPadrao', 'Alerta de retorno após (dias)', geral.diasRetornoPadrao, {
        tipo: 'number', obrigatorio: true, atributos: 'min="7" max="365" step="1"',
        ajuda: 'Cliente ativo sem consulta há mais que isso e sem retorno marcado gera alerta. Cada cliente pode ter uma periodicidade própria no cadastro.',
      })}
      ${f.texto('diasClienteSumido', 'Cliente sumido após (dias)', geral.diasClienteSumido, {
        tipo: 'number', obrigatorio: true, atributos: 'min="8" max="730" step="1"',
        ajuda: 'Depois disso, o sistema sugere marcar como inativo e enviar reativação.',
      })}
      ${f.texto('diasFaltaRemarcar', 'Alerta de falta sem remarcação após (dias)', geral.diasFaltaRemarcar ?? 7, {
        tipo: 'number', obrigatorio: true, atributos: 'min="1" max="60" step="1"',
        ajuda: 'Paciente que faltou e não marcou outra consulta nesse prazo gera alerta.',
      })}
      ${f.texto('diasLeadParado', 'Lead parado após (dias na mesma etapa)', geral.diasLeadParado ?? 7, {
        tipo: 'number', obrigatorio: true, atributos: 'min="1" max="90" step="1"',
        ajuda: 'Aparece na lista "Leads parados" do Dashboard.',
      })}
      ${f.texto('intervaloEntreConsultasMin', 'Intervalo entre consultas (min)', geral.intervaloEntreConsultasMin, {
        tipo: 'number', obrigatorio: true, atributos: 'min="0" max="60" step="5"',
      })}
      ${f.texto('chavePix', 'Chave Pix da clínica', geral.chavePix, {
        ajuda: 'Enviada pelo agente nos lembretes de pagamento (fase 10).',
      })}
    `;
    modal.formulario({
      titulo: 'Regras gerais',
      corpo,
      ler: (form) => ({
        nomeClinica: f.valor(form, 'nomeClinica').replace(/\s+/g, ' ').slice(0, 60),
        diasRetornoPadrao: f.numero(form, 'diasRetornoPadrao'),
        diasClienteSumido: f.numero(form, 'diasClienteSumido'),
        diasFaltaRemarcar: f.numero(form, 'diasFaltaRemarcar'),
        diasLeadParado: f.numero(form, 'diasLeadParado'),
        intervaloEntreConsultasMin: f.numero(form, 'intervaloEntreConsultasMin'),
        chavePix: f.valor(form, 'chavePix'),
      }),
      validar: (d) => {
        const erros = {};
        const faixa = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
        if (d.nomeClinica.length < 3) erros.nomeClinica = 'Informe o nome (pelo menos 3 letras).';
        if (!faixa(d.diasRetornoPadrao, 7, 365)) erros.diasRetornoPadrao = 'Use um número inteiro entre 7 e 365.';
        if (!faixa(d.diasClienteSumido, 8, 730)) erros.diasClienteSumido = 'Use um número inteiro entre 8 e 730.';
        else if (!erros.diasRetornoPadrao && d.diasClienteSumido <= d.diasRetornoPadrao) {
          erros.diasClienteSumido = 'Precisa ser maior que o prazo do alerta de retorno.';
        }
        if (!faixa(d.diasFaltaRemarcar, 1, 60)) erros.diasFaltaRemarcar = 'Use um número inteiro entre 1 e 60.';
        if (!faixa(d.diasLeadParado, 1, 90)) erros.diasLeadParado = 'Use um número inteiro entre 1 e 90.';
        if (!faixa(d.intervaloEntreConsultasMin, 0, 60)) erros.intervaloEntreConsultasMin = 'Use um número inteiro entre 0 e 60.';
        return erros;
      },
      salvar: async (d) => {
        await store.update('configuracoes', 'geral', d);
        ui.toast('Regras salvas.');
      },
    });
  }

  // ---------------- Equipe (nuvem) ----------------

  const PAPEIS = { admin: 'Administrador', profissional: 'Profissional', recepcao: 'Recepção', pendente: 'Aguardando liberação', desativado: 'Desativado' };

  function blocoEquipe(equipe, profissionais, erro) {
    const { utils } = NutriDudu;
    const eu = NutriDudu.nuvem.perfilAtual()?.userId;
    const opcoes = (lista, valor) => Object.entries(lista).map(([v, r]) => `<option value="${v}"${v === valor ? ' selected' : ''}>${utils.escapeHtml(r)}</option>`).join('');
    const profs = Object.fromEntries(profissionais.map((p) => [p.id, p.nome]));
    return `
      <section class="card">
        <h2 class="card-title">Equipe e acessos</h2>
        <p class="muted small card-sub">Quem pode entrar no sistema e o que cada um vê. Para cadastrar alguém: no Supabase, abra <strong>Authentication › Users › Add user</strong>, informe o e-mail e uma senha provisória e marque <em>Auto Confirm User</em>. A pessoa aparece aqui como "Aguardando liberação".</p>
        ${erro ? `<p class="alerta alerta-perigo">${utils.escapeHtml(erro)}</p>` : ''}
        ${equipe.length ? `
          <div class="tabela-rolagem">
            <table class="tabela-simples tabela-equipe">
              <thead><tr><th scope="col">Pessoa</th><th scope="col">Perfil</th><th scope="col">Ficha de profissional</th><th scope="col"><span class="visualmente-oculto">Ações</span></th></tr></thead>
              <tbody>
                ${equipe.map((p) => `
                  <tr data-conta="${utils.escapeHtml(p.user_id)}">
                    <td><strong>${utils.escapeHtml(p.nome || p.email)}</strong>${p.user_id === eu ? ' <span class="muted small">(você)</span>' : ''}<span class="muted small bloco">${utils.escapeHtml(p.email || '')}</span></td>
                    <td><select data-campo="papel" aria-label="Perfil de ${utils.escapeHtml(p.nome || p.email)}">${opcoes(PAPEIS, p.papel)}</select></td>
                    <td><select data-campo="profissional_id" aria-label="Ficha de profissional de ${utils.escapeHtml(p.nome || p.email)}"><option value="">—</option>${opcoes(profs, p.profissional_id || '')}</select></td>
                    <td><button type="button" class="btn btn-pequeno" data-salvar-perfil>Salvar</button></td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
          <p class="muted small">Profissional: liga o acesso à ficha de nutricionista (a agenda dela, os números dela). Recepção não vê dados clínicos. "Desativado" bloqueia o acesso sem apagar o histórico.</p>` : ''}
      </section>`;
  }

  async function salvarPerfil(linha) {
    const { ui } = NutriDudu;
    const papel = linha.querySelector('[data-campo="papel"]').value;
    const profissionalId = linha.querySelector('[data-campo="profissional_id"]').value || null;
    if (papel === 'profissional' && !profissionalId) {
      ui.toast('Escolha a ficha de profissional desta pessoa.', 'info');
      return;
    }
    try {
      await NutriDudu.nuvem.atualizarPerfil(linha.dataset.conta, { papel, profissional_id: profissionalId });
      ui.toast('Acesso atualizado. Vale no próximo login da pessoa.');
      NutriDudu.recarregarPagina();
    } catch (erro) {
      ui.toast(erro.message, 'info');
    }
  }

  async function comecarDoZero() {
    const { modal, form: f, store, ui } = NutriDudu;
    modal.formulario({
      titulo: 'Começar do zero',
      corpo: `
        <p class="alerta alerta-perigo">Apaga <strong>todos</strong> os pacientes, consultas, prontuários, fotos, pacotes, cobranças e conversas da nuvem. Não dá para desfazer.</p>
        <p>Ficam: serviços, profissionais, horários e regras gerais.</p>
        ${f.texto('confirmacao', 'Para confirmar, digite APAGAR', '', { obrigatorio: true, atributos: 'autocomplete="off"' })}
        ${f.chave('copiaAntes', 'Baixar um backup antes de apagar', true)}`,
      textoSalvar: 'Apagar e começar do zero',
      ler: (form) => ({ confirmacao: f.valor(form, 'confirmacao'), copiaAntes: f.marcado(form, 'copiaAntes') }),
      validar: (d) => (d.confirmacao === 'APAGAR' ? {} : { confirmacao: 'Digite APAGAR (em maiúsculas) para confirmar.' }),
      salvar: async (d) => {
        if (d.copiaAntes) await NutriDudu.backup.exportar();
        const tudo = await store.exportarTudo();
        await store.importarTudo({
          configuracoes: tudo.configuracoes, profissionais: tudo.profissionais, horarios: tudo.horarios, servicos: tudo.servicos,
        }, { limparFotos: true });
        ui.toast('Pronto: a clínica começa do zero.');
      },
    });
  }

  // ---------------- Página ----------------


  // ---------------- Assistente do WhatsApp (fase 10) ----------------

  // Mesmos valores padrão do servidor (supabase/fonte/nucleo.js).
  const PADRAO_AGENTE = { ativo: false, informacoes: '', horarioEquipe: 'segunda a sexta, das 8h às 18h', limiteMensalUsd: 50, maxRespostasDia: 30, diasPresencial: [1, 2, 3, 4, 5], diasOnline: [0, 1, 2, 3, 4, 5, 6] };

  const OPCOES_DIAS = () => [1, 2, 3, 4, 5, 6, 0].map((d) => [String(d), NutriDudu.config.DIAS_SEMANA[d]]);
  const nomesDias = (dias) => {
    const lista = [1, 2, 3, 4, 5, 6, 0].filter((d) => (dias || []).includes(d));
    if (!lista.length) return 'nenhum';
    if (lista.join() === '1,2,3,4,5') return 'segunda a sexta';
    if (lista.length === 7) return 'todos os dias';
    return lista.map((d) => NutriDudu.config.DIAS_SEMANA[d]).join(', ');
  };

  function blocoAgente(cfg, semWhats = false) {
    const { utils, permissoes, ui } = NutriDudu;
    const pode = permissoes.pode('configurarAgente');
    if (semWhats) cfg = { ...cfg, ativo: false };
    return `
      <section class="card" data-bloco-agente>
        <div class="secao-cabecalho">
          <h2 class="card-title">Assistente do WhatsApp</h2>
          ${ui.badge(cfg.ativo ? 'Ligado' : 'Desligado', cfg.ativo ? 'sucesso' : 'neutro')}
        </div>
        ${semWhats ? '<div class="alerta alerta-aviso small">Desligado porque o WhatsApp da clínica está desligado (Mensagens automáticas). Volta a funcionar se o WhatsApp da clínica for religado.</div>' : ''}
        <p class="muted small card-sub">O Assistente Nutri Dudu responde no WhatsApp da clínica: tira dúvidas, mostra horários livres, agenda, remarca, confirma e informa saldo de pacote e pagamentos. Nunca dá orientação de saúde: nesses casos (e quando não sabe) chama a equipe.</p>
        <table class="tabela-simples">
          <tr><th scope="row">Horário da equipe</th><td>${utils.escapeHtml(cfg.horarioEquipe || '—')}</td></tr>
          <tr><th scope="row">Dias que ele agenda</th><td>Presencial: ${utils.escapeHtml(nomesDias(cfg.diasPresencial || cfg.diasAgenda))}<br>Online: ${utils.escapeHtml(nomesDias(cfg.diasOnline))}</td></tr>
          <tr><th scope="row">Limites</th><td>até ${cfg.maxRespostasDia} respostas por conversa por dia · até US$ ${Number(cfg.limiteMensalUsd).toFixed(2)} por mês</td></tr>
          <tr><th scope="row">Informações da clínica</th><td class="pre-linha small">${cfg.informacoes ? utils.escapeHtml(cfg.informacoes) : '<span class="muted">Nenhuma ainda. Escreva endereço, formas de pagamento, regras de cancelamento…</span>'}</td></tr>
        </table>
        <div data-uso-agente></div>
        ${pode ? `
          <div class="acoes-linha">
            <button type="button" class="btn btn-pequeno btn-primary" data-alternar-agente>${cfg.ativo ? 'Desligar assistente' : 'Ligar assistente'}</button>
            <button type="button" class="btn btn-pequeno" data-editar-agente>Editar</button>
          </div>` : '<p class="muted small">Só o administrador altera o assistente.</p>'}
      </section>`;
  }

  async function mostrarUsoAgente(container, cfg) {
    const { nuvem, permissoes, utils } = NutriDudu;
    const alvo = container.querySelector('[data-uso-agente]');
    if (!alvo || !permissoes.pode('configurarAgente')) return;
    if (!nuvem.ativa()) {
      alvo.innerHTML = '<p class="muted small">Demonstração: o assistente não responde de verdade (precisa da nuvem e do WhatsApp configurados — veja supabase/WHATSAPP.md).</p>';
      return;
    }
    const mes = utils.isoDia(new Date()).slice(0, 7);
    try {
      const uso = await nuvem.usoAgente(mes);
      const gasto = Number(uso.custo_usd || 0);
      const limite = Number(cfg.limiteMensalUsd) || 0;
      const fracao = limite ? Math.min(1, gasto / limite) : 0;
      alvo.innerHTML = `
        <div class="uso-agente small">
          <span><strong>Uso neste mês:</strong> ${uso.respostas || 0} resposta(s)</span>
          <span><strong>Custo estimado:</strong> US$ ${gasto.toFixed(2)} de US$ ${limite.toFixed(2)}</span>
        </div>
        <div class="medidor${fracao >= 1 ? ' cheio' : ''}" role="img" aria-label="${Math.round(fracao * 100)}% do limite do mês"><span style="width:${(fracao * 100).toFixed(1)}%"></span></div>
        ${fracao >= 1 ? '<p class="alerta alerta-aviso small">Limite do mês atingido: o assistente está passando as conversas para a equipe. Aumente o limite se quiser que ele volte a responder.</p>' : ''}`;
    } catch (erro) {
      alvo.innerHTML = `<p class="muted small">Não foi possível ler o uso do mês. Rode o supabase/schema.sql de novo no Supabase (ele cria a tabela agente_uso). ${utils.escapeHtml(erro.message || '')}</p>`;
    }
  }

  async function salvarAgente(mudancas, aviso) {
    const { store, ui, permissoes } = NutriDudu;
    if (!permissoes.exigir('configurarAgente')) return;
    try {
      if (await store.get('configuracoes', 'agente')) await store.update('configuracoes', 'agente', mudancas);
      else await store.create('configuracoes', { ...PADRAO_AGENTE, ...mudancas }, { id: 'agente' });
      if (aviso) ui.toast(aviso);
    } catch (erro) {
      ui.toast(erro.message || 'Não foi possível salvar.', 'erro');
      throw erro;
    }
  }

  function validarAgente(d) {
    const erros = {};
    if (!(Number.isFinite(d.limiteMensalUsd) && d.limiteMensalUsd >= 1 && d.limiteMensalUsd <= 2000)) erros.limiteMensalUsd = 'Use um valor entre 1 e 2000 dólares.';
    if (!(Number.isInteger(d.maxRespostasDia) && d.maxRespostasDia >= 1 && d.maxRespostasDia <= 200)) erros.maxRespostasDia = 'Use um número inteiro entre 1 e 200.';
    if (!d.horarioEquipe) erros.horarioEquipe = 'Informe quando a equipe responde (o assistente avisa os pacientes).';
    if (!d.diasPresencial?.length && !d.diasOnline?.length) erros.diasPresencial = 'Escolha pelo menos um dia.';
    if (d.informacoes.length > 4000) erros.informacoes = 'Texto muito longo (máximo de 4000 caracteres).';
    return erros;
  }

  function abrirAgente(cfg) {
    const { form: f, modal } = NutriDudu;
    if (!NutriDudu.permissoes.exigir('configurarAgente')) return;
    modal.formulario({
      titulo: 'Assistente do WhatsApp',
      largo: true,
      corpo: `
        ${f.chave('ativo', 'Assistente ligado (responde automaticamente)', cfg.ativo, { ajuda: 'Desligado, as mensagens só ficam guardadas em Conversas, esperando a equipe.' })}
        ${f.areaTexto('informacoes', 'Informações da clínica para o assistente', cfg.informacoes, {
          linhas: 8,
          ajuda: 'O que ele pode contar aos pacientes: endereço, estacionamento, formas de pagamento, regras de cancelamento, como funciona a consulta online. Serviços, preços, profissionais e a chave Pix ele já lê do sistema. Não coloque dados de pacientes aqui.',
        })}
        ${f.texto('horarioEquipe', 'Quando a equipe responde', cfg.horarioEquipe, { obrigatorio: true, ajuda: 'Ex.: segunda a sexta, das 8h às 18h. O assistente avisa isso quando chama a equipe.' })}
        ${f.marcadores('diasPresencial', 'Dias em que o assistente agenda consulta presencial', OPCOES_DIAS(), (cfg.diasPresencial || cfg.diasAgenda || []).map(String), { obrigatorio: true })}
        ${f.marcadores('diasOnline', 'Dias em que o assistente agenda consulta online', OPCOES_DIAS(), (cfg.diasOnline || []).map(String), {
          ajuda: 'Ele só oferece horários que existem na agenda (Configurações › Horários de atendimento). A equipe continua podendo agendar qualquer dia pelo sistema.',
        })}
        <div class="grade-2">
          ${f.texto('limiteMensalUsd', 'Limite de gasto por mês (US$)', cfg.limiteMensalUsd, { tipo: 'number', obrigatorio: true, atributos: 'min="1" max="2000" step="1"', ajuda: 'Ao atingir, o assistente para e passa as conversas para a equipe.' })}
          ${f.texto('maxRespostasDia', 'Máximo de respostas por conversa por dia', cfg.maxRespostasDia, { tipo: 'number', obrigatorio: true, atributos: 'min="1" max="200" step="1"', ajuda: 'Proteção contra conversas sem fim.' })}
        </div>`,
      ler: (form) => ({
        ativo: f.marcado(form, 'ativo'),
        informacoes: form.elements.informacoes.value.trim(),
        horarioEquipe: f.valor(form, 'horarioEquipe'),
        limiteMensalUsd: f.numero(form, 'limiteMensalUsd'),
        maxRespostasDia: f.numero(form, 'maxRespostasDia'),
        diasPresencial: f.marcadosDe(form, 'diasPresencial').map(Number),
        diasOnline: f.marcadosDe(form, 'diasOnline').map(Number),
      }),
      validar: validarAgente,
      salvar: (d) => salvarAgente(d, 'Assistente atualizado.'),
    });
  }

  // ---------------- Mensagens automáticas (fase 10c) ----------------

  /** Endereço do sistema (para o link da pré-anamnese): a pasta onde está o index.html. */
  function enderecoAtual() {
    return `${location.origin}${location.pathname.replace(/[^/]*$/, '')}`.replace(/\/$/, '');
  }

  // ---------------- E-mails automáticos ----------------
  function blocoEmails(cfg, pode) {
    const { ui, utils } = NutriDudu;
    const ME = NutriDudu.mensagensEmail;
    const ativas = { ...NutriDudu.mensagensAutomaticas.PADRAO.emailAtivas, ...(cfg.emailAtivas || {}) };
    return `
      <section class="card" data-bloco-emails>
        <div class="secao-cabecalho">
          <h2 class="card-title">E-mails automáticos</h2>
          ${ui.badge(cfg.emailAtivo ? 'Ligados' : 'Desligados', cfg.emailAtivo ? 'sucesso' : 'neutro')}
        </div>
        <p class="muted small card-sub">Saem sozinhos de <strong>${utils.escapeHtml(cfg.emailNome)} &lt;${utils.escapeHtml(cfg.emailRemetente)}&gt;</strong>, para quem tem e-mail no cadastro, de segunda a sábado, das ${cfg.horaInicio}h às ${cfg.horaFim}h (o resumo do dia, todo dia às ${cfg.horaResumo ?? 7}h). Continuam aparecendo na lista do WhatsApp do Dashboard, para você mandar também.</p>
        <ul class="lista-automacoes">${Object.entries(ME.TIPOS).map(([id, nome]) => `<li>${ativas[id] ? '✅' : '⏸️'} ${utils.escapeHtml(nome)}</li>`).join('')}</ul>
        <p class="small"><strong>Respostas dos pacientes vão para:</strong> ${cfg.emailResponderPara ? utils.escapeHtml(cfg.emailResponderPara) : '<span class="muted">não informado (Editar)</span>'}</p>
        <p class="small"><strong>Resumo do dia vai para:</strong> ${cfg.emailEquipe ? utils.escapeHtml(cfg.emailEquipe) : '<span class="muted">não informado (Editar)</span>'}</p>
        ${pode ? '<div class="acoes-linha"><button type="button" class="btn btn-pequeno btn-primary" data-editar-emails>Editar</button></div>' : ''}
      </section>`;
  }

  function abrirEmails(cfg) {
    const { form: f, modal } = NutriDudu;
    const ME = NutriDudu.mensagensEmail;
    if (!NutriDudu.permissoes.exigir('configurarAgente')) return;
    const ativas = { ...NutriDudu.mensagensAutomaticas.PADRAO.emailAtivas, ...(cfg.emailAtivas || {}) };
    modal.formulario({
      titulo: 'E-mails automáticos',
      corpo: `
        ${f.chave('emailAtivo', 'E-mails automáticos ligados', Boolean(cfg.emailAtivo))}
        ${f.texto('emailResponderPara', 'Respostas dos pacientes vão para (seu e-mail)', cfg.emailResponderPara, { tipo: 'email', placeholder: 'seuemail@gmail.com' })}
        ${f.texto('emailEquipe', 'Resumo do dia vai para', cfg.emailEquipe, { tipo: 'email', placeholder: 'seuemail@gmail.com' })}
        <p class="small"><strong>Quais e-mails mandar:</strong></p>
        ${Object.entries(ME.TIPOS).map(([id, nome]) => f.chave(`email_${id}`, nome, ativas[id] !== false)).join('')}`,
      ler: (form) => ({
        emailAtivo: f.marcado(form, 'emailAtivo'),
        emailResponderPara: f.valor(form, 'emailResponderPara'),
        emailEquipe: f.valor(form, 'emailEquipe'),
        emailAtivas: Object.fromEntries(Object.keys(ME.TIPOS).map((id) => [id, f.marcado(form, `email_${id}`)])),
      }),
      validar: (d) => {
        const e = {};
        if (d.emailResponderPara && !ME.emailValido(d.emailResponderPara)) e.emailResponderPara = 'E-mail inválido.';
        if (d.emailEquipe && !ME.emailValido(d.emailEquipe)) e.emailEquipe = 'E-mail inválido.';
        if (d.emailAtivo && !d.emailResponderPara) e.emailResponderPara = 'Informe para onde vão as respostas.';
        return e;
      },
      salvar: (d) => salvarAutomacoes(d, 'E-mails automáticos atualizados.'),
    });
  }

  function blocoAutomacoes(cfg, status, geral) {
    const { utils, permissoes, ui, mensagensAutomaticas: MA } = NutriDudu;
    const pode = permissoes.pode('configurarAgente');
    const naNuvem = NutriDudu.nuvem.ativa();
    const ligadas = Object.values(cfg.ativas).filter(Boolean).length;
    const itens = Object.entries(MA.MODELOS).map(([id, m]) => `
      <li class="automacao-item">
        <div class="automacao-info">
          <strong>${utils.escapeHtml(m.titulo)}</strong>
          ${ui.badge(cfg.ativas[id] ? 'Ligada' : 'Desligada', cfg.ativas[id] ? 'sucesso' : 'neutro')}
          ${ui.badge(MA.CATEGORIAS[m.categoria], m.categoria === 'MARKETING' ? 'alerta' : 'info')}
          <span class="muted small bloco">${utils.escapeHtml(m.quando)}</span>
          <span class="muted small bloco">Modelo: <code>${utils.escapeHtml(cfg.modelos[id] || '—')}</code></span>
        </div>
        <button type="button" class="btn btn-pequeno" data-ver-modelo="${id}">Texto para a Meta</button>
      </li>`).join('');
    const ultima = status?.ultimaExecucao
      ? `Última verificação: ${utils.data(status.ultimaExecucao)} às ${utils.hora(status.ultimaExecucao)}${status.foraDoHorario ? ' (fora do horário: nada enviado)' : ` · ${status.enviados} enviada(s)${status.erros?.length ? ` · ${status.erros.length} erro(s)` : ''}`}`
      : 'Ainda não rodou nenhuma vez.';
    return `
      <section class="card" data-bloco-automacoes>
        <div class="secao-cabecalho">
          <h2 class="card-title">Mensagens automáticas</h2>
          ${cfg.whatsappOficial === false ? ui.badge('WhatsApp da clínica desligado', 'alerta') : ui.badge(ligadas ? `${ligadas} ligada(s)` : 'Todas desligadas', ligadas ? 'sucesso' : 'neutro')}
        </div>
        ${cfg.whatsappOficial === false ? '<div class="alerta alerta-aviso small"><strong>WhatsApp da clínica desligado.</strong> Nada sai pelo número da clínica. As mensagens do dia aparecem no <a href="#/">Dashboard › Mensagens pra mandar hoje</a>, com o texto pronto para enviar pelo seu WhatsApp.</div>' : ''}
        <p class="muted small card-sub">Lembretes e avisos que a clínica envia pelo WhatsApp. Se a pessoa escreveu nas últimas 24 horas, vai como mensagem normal (sem custo); se não, usa o <strong>modelo aprovado pela Meta</strong>. Só para quem deu consentimento de WhatsApp e não pediu para PARAR, de segunda a sábado, das ${cfg.horaInicio}h às ${cfg.horaFim}h.</p>
        <ul class="lista-automacoes">${itens}</ul>
        <p class="small"><strong>Avisos para a equipe vão para:</strong> ${MA.telefonesDaEquipe(cfg.telefonesEquipe).length ? utils.escapeHtml(MA.telefonesDaEquipe(cfg.telefonesEquipe).map((t) => utils.formatarTelefone(t.slice(2))).join(', ')) : '<span class="muted">nenhum celular informado (Editar)</span>'}</p>
        <p class="small"><strong>Avaliação no Google:</strong> ${cfg.linkAvaliacao ? `<a href="${utils.escapeHtml(cfg.linkAvaliacao)}" target="_blank" rel="noopener">${utils.escapeHtml(cfg.linkAvaliacao)}</a>` : '<span class="muted">link não informado (Editar): quem responder "Ótima" só recebe o agradecimento</span>'}</p>
        <p class="small"><strong>Link da pré-anamnese:</strong> ${cfg.linkSistema ? `<code>${utils.escapeHtml(cfg.linkSistema)}/pre-anamnese.html</code>` : '<span class="muted">endereço do sistema ainda não informado (Editar)</span>'}</p>
        ${status?.erros?.length ? `<div class="alerta alerta-aviso small"><strong>Erros na última verificação:</strong><ul>${status.erros.map((e) => `<li>${utils.escapeHtml(MA.MODELOS[e.automacao]?.titulo || e.automacao)} — ${utils.escapeHtml(e.pessoa || '')}: ${utils.escapeHtml(e.motivo)}</li>`).join('')}</ul></div>` : ''}
        <p class="muted small" data-status-automacoes>${utils.escapeHtml(naNuvem ? ultima : 'Demonstração: as mensagens não são enviadas de verdade (precisa da nuvem, do WhatsApp e do agendamento — veja supabase/AUTOMACOES.md).')}</p>
        ${pode ? `
          <div class="acoes-linha">
            <button type="button" class="btn btn-pequeno btn-primary" data-editar-automacoes>Editar</button>
            <button type="button" class="btn btn-pequeno" data-ver-resumo>Ver o resumo de hoje</button>
            ${naNuvem ? '<button type="button" class="btn btn-pequeno" data-rodar-automacoes>Verificar e enviar agora</button><button type="button" class="btn btn-pequeno" data-modelos-meta>Modelos na Meta</button>' : ''}
          </div>` : '<p class="muted small">Só o administrador altera as mensagens automáticas.</p>'}
      </section>`;
  }

  function verModelo(id, cfg, geral) {
    const { utils, modal, ui, mensagensAutomaticas: MA } = NutriDudu;
    const m = MA.MODELOS[id];
    const corpo = m.corpo(geral?.nomeClinica || 'Nutri Dudu');
    const linha = (rotulo, valor, copiar = false) => `
      <div class="modelo-linha">
        <span class="muted small">${utils.escapeHtml(rotulo)}</span>
        <div class="modelo-valor"><span${copiar ? ' class="copiavel"' : ''}>${utils.escapeHtml(valor)}</span>${copiar ? `<button type="button" class="btn btn-pequeno" data-copiar="${utils.escapeHtml(valor)}">Copiar</button>` : ''}</div>
      </div>`;
    modal.painel({
      titulo: `Modelo: ${m.titulo}`,
      corpo: `
        <p class="muted small">Cadastre no <strong>Gerenciador do WhatsApp › Modelos de mensagem › Criar modelo</strong> exatamente assim (passo a passo em supabase/AUTOMACOES.md). A Meta revisa em minutos ou algumas horas.</p>
        ${linha('Nome do modelo', cfg.modelos[id] || m.nomePadrao, true)}
        ${linha('Categoria', `${MA.CATEGORIAS[m.categoria]} (${m.categoria})`)}
        ${linha('Idioma', 'Português (BR) — pt_BR')}
        ${linha('Corpo da mensagem', corpo, true)}
        ${m.botoes ? linha('Botões (resposta rápida)', m.botoes.join(' · ')) : ''}
        <div class="modelo-linha">
          <span class="muted small">Exemplos das variáveis (a Meta pede)</span>
          <ol class="small">${m.variaveis.map((v, i) => `<li><code>{{${i + 1}}}</code> ${utils.escapeHtml(v)} — ex.: <strong>${utils.escapeHtml(m.exemplo[i])}</strong></li>`).join('')}</ol>
        </div>
        <p class="small"><strong>Como chega para o paciente:</strong></p>
        <p class="previa-whatsapp">${utils.escapeHtml(MA.preencher(corpo, m.exemplo))}${m.botoes ? `<span class="previa-botoes">${m.botoes.map((b) => `<span>${utils.escapeHtml(b)}</span>`).join('')}</span>` : ''}</p>`,
    });
    document.querySelectorAll('dialog[open] [data-copiar]').forEach((b) => b.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(b.dataset.copiar);
        ui.toast('Copiado!');
      } catch (erro) {
        ui.toast('Não deu para copiar automaticamente. Selecione o texto e copie.', 'info');
      }
    }));
  }

  // ---------------- Agendamento pelo site ----------------

  const linkSite = () => `${enderecoAtual()}/agendar.html`;

  function blocoSite(cfg, servicos, agenteCfg) {
    const { utils, ui, permissoes } = NutriDudu;
    const pode = permissoes.pode('configurarAgente');
    const nomes = servicos.filter((x) => (cfg.servicoIds || []).includes(x.id) && x.ativo !== false).map((x) => x.nome);
    const dias = (lista) => [...lista].sort((a, b) => a - b).map((d) => ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'][d]).join(', ');
    return `
      <section class="card" data-bloco-site>
        <div class="secao-cabecalho">
          <h2 class="card-title">Agendamento pelo site</h2>
          ${ui.badge(cfg.ativo ? 'Aberto' : 'Fechado', cfg.ativo ? 'sucesso' : 'neutro')}
        </div>
        <p class="muted small card-sub">Uma página em que o paciente escolhe o serviço e um horário livre sozinho (para a bio do Instagram, o Google ou o WhatsApp). Mostra só uma seleção curta dos próximos horários, como o assistente. A consulta entra na agenda como "agendada pelo site", e o paciente recebe o lembrete e a pré-anamnese pelo WhatsApp.</p>
        <p class="small"><strong>Link da página:</strong> <a href="${utils.escapeHtml(linkSite())}" target="_blank" rel="noopener">${utils.escapeHtml(linkSite())}</a></p>
        <p class="small"><strong>Serviços:</strong> ${nomes.length ? utils.escapeHtml(nomes.join(', ')) : '<span class="muted">nenhum escolhido (Editar)</span>'}</p>
        <p class="small"><strong>Regras:</strong> com pelo menos ${Number(cfg.antecedenciaHoras)} h de antecedência, até ${Number(cfg.diasFrente)} dias à frente · presencial: ${utils.escapeHtml(dias(agenteCfg.diasPresencial || agenteCfg.diasAgenda || [1, 2, 3, 4, 5]))} · online: ${utils.escapeHtml(dias(agenteCfg.diasOnline || [0, 1, 2, 3, 4, 5, 6]))} <span class="muted">(os mesmos dias do assistente)</span></p>
        ${pode ? `
          <div class="acoes-linha">
            <button type="button" class="btn btn-pequeno btn-primary" data-editar-site>Editar</button>
            <button type="button" class="btn btn-pequeno" data-copiar-site>Copiar o link</button>
            <a class="btn btn-pequeno" href="agendar.html#demo" target="_blank" rel="noopener">Ver demonstração</a>
          </div>` : '<p class="muted small">Só o administrador altera o agendamento pelo site.</p>'}
      </section>`;
  }

  function abrirSite(cfg, servicos) {
    const { form: f, modal, store, ui, permissoes } = NutriDudu;
    if (!permissoes.exigir('configurarAgente')) return;
    const opcoes = servicos.filter((x) => x.ativo !== false).map((x) => [x.id, `${x.nome} (${NutriDudu.utils.moeda(x.valor)})`]);
    modal.formulario({
      titulo: 'Agendamento pelo site',
      largo: true,
      corpo: `
        ${f.chave('ativo', 'Página aberta para agendamentos', cfg.ativo, { ajuda: 'Fechada, a página mostra "agendamento indisponível" e o botão do WhatsApp da clínica.' })}
        ${f.marcadores('servicoIds', 'Serviços que o paciente pode marcar sozinho', opcoes, cfg.servicoIds || [], { ajuda: 'Normalmente a consulta inicial e o retorno. Pacotes costumam ser combinados com a equipe.' })}
        <div class="grade-2">
          ${f.texto('antecedenciaHoras', 'Antecedência mínima (horas)', cfg.antecedenciaHoras, { tipo: 'number', atributos: 'min="1" max="72" step="1"' })}
          ${f.texto('diasFrente', 'Até quantos dias à frente', cfg.diasFrente, { tipo: 'number', atributos: 'min="3" max="90" step="1"' })}
        </div>
        ${f.texto('whatsappClinica', 'WhatsApp da clínica (para o botão "Falar com a clínica")', cfg.whatsappClinica, { placeholder: '(27) 99999-0000', ajuda: 'O número em que os pacientes falam com a clínica. Pode deixar em branco.' })}
        ${f.areaTexto('mensagem', 'Mensagem no topo da página (opcional)', cfg.mensagem, { ajuda: 'Ex.: "Consultas presenciais de segunda a sexta e online também aos sábados."' })}
        <p class="muted small">Os dias de atendimento presencial e online são os mesmos do assistente (Configurações › Assistente do WhatsApp › Editar).</p>`,
      ler: (form) => ({
        ativo: f.marcado(form, 'ativo'),
        servicoIds: f.marcadosDe(form, 'servicoIds'),
        antecedenciaHoras: f.numero(form, 'antecedenciaHoras'),
        diasFrente: f.numero(form, 'diasFrente'),
        whatsappClinica: f.valor(form, 'whatsappClinica'),
        mensagem: f.valor(form, 'mensagem').slice(0, 500),
      }),
      validar: (d) => {
        const erros = {};
        if (d.ativo && !d.servicoIds.length) erros.servicoIds = 'Escolha pelo menos um serviço.';
        if (!(Number.isInteger(d.antecedenciaHoras) && d.antecedenciaHoras >= 1 && d.antecedenciaHoras <= 72)) erros.antecedenciaHoras = 'Entre 1 e 72 horas.';
        if (!(Number.isInteger(d.diasFrente) && d.diasFrente >= 3 && d.diasFrente <= 90)) erros.diasFrente = 'Entre 3 e 90 dias.';
        const dig = NutriDudu.utils.soDigitos(d.whatsappClinica);
        if (d.whatsappClinica && !(dig.length >= 10 && dig.length <= 13)) erros.whatsappClinica = 'Informe o número com DDD.';
        return erros;
      },
      salvar: async (d) => {
        const dig = NutriDudu.utils.soDigitos(d.whatsappClinica);
        const dados = { ...d, whatsappClinica: dig ? (dig.length <= 11 ? `55${dig}` : dig) : '' };
        if (await store.get('configuracoes', 'agendamento_site')) await store.update('configuracoes', 'agendamento_site', dados);
        else await store.create('configuracoes', dados, { id: 'agendamento_site' });
        ui.toast(d.ativo ? 'Agendamento pelo site aberto.' : 'Agendamento pelo site atualizado.');
      },
    });
  }

  /** Prévia do "Resumo do dia" com os dados de agora (o mesmo texto que o servidor envia). */
  async function verResumo() {
    const { store, modal, utils } = NutriDudu;
    const [consultas, pessoas, lancamentos, conversas, espera, profissionais, checkins] = await Promise.all(
      ['consultas', 'pessoas', 'lancamentos', 'conversas', 'espera', 'profissionais', 'checkins'].map((c) => store.list(c)),
    );
    const r = NutriDudu.resumoDia.montar({ consultas, pessoas, lancamentos, conversas, espera, profissionais, checkins });
    modal.painel({
      titulo: 'Resumo de hoje',
      corpo: `
        <p class="muted small">É isto que chega no celular da equipe quando o "Resumo do dia" está ligado (como mensagem normal, se o celular escreveu para o número nas últimas 24 horas).</p>
        <p class="previa-whatsapp">${utils.escapeHtml(r.texto)}</p>
        <p class="muted small">Fora das 24 horas, vai pelo modelo aprovado, num parágrafo só:</p>
        <p class="previa-whatsapp">${utils.escapeHtml(NutriDudu.mensagensAutomaticas.preencher(NutriDudu.mensagensAutomaticas.MODELOS.resumoDia.corpo(), r.parametros))}</p>`,
    });
  }

  async function salvarAutomacoes(mudancas, aviso) {
    const { store, ui, permissoes } = NutriDudu;
    if (!permissoes.exigir('configurarAgente')) return;
    if (await store.get('configuracoes', 'automacoes')) await store.update('configuracoes', 'automacoes', mudancas);
    else await store.create('configuracoes', mudancas, { id: 'automacoes' });
    if (aviso) ui.toast(aviso);
  }

  function validarAutomacoes(d) {
    const erros = {};
    const ligadas = Object.values(d.ativas).some(Boolean);
    if (d.ativas.preAnamnese && !/^https:\/\/\S+$/.test(d.linkSistema)) erros.linkSistema = 'Para a pré-anamnese, informe o endereço do sistema (começa com https://).';
    else if (d.linkSistema && !/^https?:\/\/\S+$/.test(d.linkSistema)) erros.linkSistema = 'Endereço inválido.';
    if (d.linkAvaliacao && !/^https:\/\/\S+$/.test(d.linkAvaliacao)) erros.linkAvaliacao = 'Cole o link completo, começando com https://.';
    if ((d.ativas.avisoEquipe || d.ativas.resumoDia) && !NutriDudu.mensagensAutomaticas.telefonesDaEquipe(d.telefonesEquipe).length) erros.telefonesEquipe = 'Informe pelo menos um celular com DDD.';
    if (!(Number.isInteger(d.horaInicio) && d.horaInicio >= 6 && d.horaInicio <= 12)) erros.horaInicio = 'Entre 6 e 12.';
    if (!(Number.isInteger(d.horaResumo) && d.horaResumo >= 5 && d.horaResumo <= 12)) erros.horaResumo = 'Entre 5 e 12.';
    if (!(Number.isInteger(d.horaFim) && d.horaFim >= 14 && d.horaFim <= 22 && d.horaFim > d.horaInicio)) erros.horaFim = 'Entre 14 e 22.';
    Object.entries(d.modelos).forEach(([id, nome]) => {
      if (nome && !/^[a-z0-9_]{1,512}$/.test(nome)) erros[`modelo_${id}`] = 'Só letras minúsculas, números e _ (como na Meta).';
      else if (!nome && d.ativas[id] && ligadas && d.whatsappOficial !== false) erros[`modelo_${id}`] = 'Informe o nome do modelo aprovado.';
    });
    return erros;
  }

  function abrirAutomacoes(cfg) {
    const { form: f, modal, utils, mensagensAutomaticas: MA } = NutriDudu;
    if (!NutriDudu.permissoes.exigir('configurarAgente')) return;
    const linhas = Object.entries(MA.MODELOS).map(([id, m]) => `
      <fieldset class="bloco-pacote">
        <legend>${utils.escapeHtml(m.titulo)}</legend>
        ${f.chave(`ativa_${id}`, 'Ligada', cfg.ativas[id], { ajuda: utils.escapeHtml(m.quando) })}
        ${f.texto(`modelo_${id}`, 'Nome do modelo aprovado na Meta', cfg.modelos[id], { placeholder: m.nomePadrao })}
      </fieldset>`).join('');
    modal.formulario({
      titulo: 'Mensagens automáticas',
      largo: true,
      corpo: `
        ${f.chave('whatsappOficial', 'WhatsApp oficial da clínica ligado', cfg.whatsappOficial !== false, { ajuda: 'Desligue se o número da clínica estiver fora do ar: o sistema para de enviar pelo WhatsApp e passa a montar as mensagens do dia para você enviar pelo seu WhatsApp (Dashboard).' })}
        ${f.texto('linkSistema', 'Endereço do sistema (para o link da pré-anamnese)', cfg.linkSistema || (NutriDudu.nuvem.ativa() ? enderecoAtual() : ''), {
          placeholder: 'https://…/crm-nutri-dudu', ajuda: 'O endereço onde a equipe abre o sistema. O paciente recebe um link para a página "pre-anamnese.html" dessa pasta.',
        })}
        ${f.texto('telefonesEquipe', 'Celulares da equipe para os avisos', cfg.telefonesEquipe, {
          placeholder: '(27) 99999-0000, (27) 98888-0000',
          ajuda: 'Recebem o "Aviso para a equipe" quando um paciente fica esperando resposta, e o "Resumo do dia". Separe por vírgula. Enquanto usar o número de teste da Meta, cada celular precisa estar na lista de destinatários de teste.',
        })}
        ${f.texto('linkAvaliacao', 'Link para avaliar a clínica no Google', cfg.linkAvaliacao, {
          placeholder: 'https://g.page/r/…/review',
          ajuda: 'Vai para quem responder "Ótima" na mensagem "Depois da consulta". No Perfil da Empresa no Google, toque em "Pedir avaliações" e copie o link.',
        })}
        <div class="grade-2">
          ${f.texto('horaInicio', 'Enviar a partir das (hora)', cfg.horaInicio, { tipo: 'number', atributos: 'min="6" max="12" step="1"' })}
          ${f.texto('horaFim', 'Até as (hora)', cfg.horaFim, { tipo: 'number', atributos: 'min="14" max="22" step="1"' })}
        </div>
        ${f.texto('horaResumo', 'Resumo do dia para a equipe às (hora)', cfg.horaResumo ?? 7, { tipo: 'number', atributos: 'min="5" max="12" step="1"', ajuda: 'Sai todo dia nesse horário, inclusive sábado e domingo.' })}
        <p class="muted small">Ligue cada mensagem só depois que o modelo dela estiver <strong>aprovado</strong> na Meta (o botão "Texto para a Meta" mostra o que cadastrar).</p>
        ${linhas}`,
      ler: (form) => ({
        linkSistema: f.valor(form, 'linkSistema').replace(/\/+$/, '').replace(/\/index\.html$/, ''),
        telefonesEquipe: f.valor(form, 'telefonesEquipe'),
        linkAvaliacao: f.valor(form, 'linkAvaliacao'),
        horaInicio: f.numero(form, 'horaInicio'),
        horaFim: f.numero(form, 'horaFim'),
        horaResumo: f.numero(form, 'horaResumo'),
        whatsappOficial: f.marcado(form, 'whatsappOficial'),
        ativas: Object.fromEntries(Object.keys(MA.MODELOS).map((id) => [id, f.marcado(form, `ativa_${id}`)])),
        modelos: Object.fromEntries(Object.keys(MA.MODELOS).map((id) => [id, f.valor(form, `modelo_${id}`)])),
      }),
      validar: validarAutomacoes,
      salvar: (d) => salvarAutomacoes(d, 'Mensagens automáticas atualizadas.'),
    });
  }

  async function rodarAutomacoes(botao) {
    const { ui, utils, modal, nuvem, mensagensAutomaticas: MA } = NutriDudu;
    botao.disabled = true;
    botao.textContent = 'Verificando…';
    try {
      const r = await nuvem.rodarAutomacoes();
      const lista = (itens, vazio) => (itens.length ? `<ul class="small">${itens.map((x) => `<li>${utils.escapeHtml(MA.MODELOS[x.automacao]?.titulo || x.automacao)} — ${utils.escapeHtml(x.pessoa || '')}${x.motivo ? `: ${utils.escapeHtml(x.motivo)}` : x.via === 'texto' ? ' (mensagem normal)' : ' (modelo)'}</li>`).join('')}</ul>` : `<p class="muted small">${vazio}</p>`);
      modal.painel({
        titulo: 'Verificação das mensagens automáticas',
        corpo: r.foraDoHorario
          ? '<p>Fora do horário de envio (ou domingo): nada foi enviado. Tente de novo dentro do horário configurado.</p>'
          : `<h3 class="small">Enviadas (${r.enviados.length})</h3>${lista(r.enviados, 'Nenhuma mensagem precisava ser enviada agora.')}
             ${r.erros.length ? `<h3 class="small">Erros (${r.erros.length})</h3>${lista(r.erros, '')}` : ''}
             ${r.pulados.length ? `<h3 class="small">Não enviadas (${r.pulados.length})</h3>${lista(r.pulados.slice(0, 30), '')}` : ''}`,
      });
    } catch (erro) {
      ui.toast(erro.message || 'Não foi possível verificar agora.', 'erro');
    } finally {
      botao.disabled = false;
      botao.textContent = 'Verificar e enviar agora';
    }
  }

  /** Situação dos modelos na Meta e criação dos que faltam, sem sair do sistema. */
  async function modelosMeta(botao, criar = []) {
    const { ui, utils, modal, nuvem, mensagensAutomaticas: MA } = NutriDudu;
    const STATUS = { APPROVED: ['Aprovado', 'sucesso'], PENDING: ['Em análise', 'alerta'], IN_APPEAL: ['Em análise', 'alerta'], REJECTED: ['Recusado', 'perigo'], PAUSED: ['Pausado', 'perigo'], DISABLED: ['Desativado', 'perigo'], NAO_CRIADO: ['Não criado', 'neutro'] };
    const textoOriginal = botao?.textContent;
    if (botao) { botao.disabled = true; botao.textContent = criar.length ? 'Criando…' : 'Consultando…'; }
    try {
      const r = await nuvem.modelosMeta(criar);
      const erroDe = Object.fromEntries((r.criados || []).filter((c) => !c.ok).map((c) => [c.id, c.erro]));
      const linhas = Object.entries(r.situacao).map(([chave, info]) => {
        const [id, masc] = chave.split(':');
        const m = MA.MODELOS[id];
        if (!m) return '';
        const st = info.status || 'NAO_CRIADO';
        const [rotulo, variante] = STATUS[st] || [st, 'neutro'];
        return `<tr>
          <td>${st === 'NAO_CRIADO' ? `<input type="checkbox" data-criar-modelo="${chave}"${id === 'cobranca' ? '' : ' checked'} aria-label="Criar ${utils.escapeHtml(m.titulo)}">` : ''}</td>
          <td>${utils.escapeHtml(m.titulo)}${masc ? ' <span class="small">(versão para homens 💪)</span>' : ''}<span class="muted small bloco"><code>${utils.escapeHtml(info.nome || m.nomePadrao)}</code> · ${utils.escapeHtml(MA.CATEGORIAS[m.categoria])}</span>
            ${erroDe[chave] ? `<span class="texto-perigo small bloco">${utils.escapeHtml(erroDe[chave])}</span>` : ''}</td>
          <td>${ui.badge(rotulo, variante)}</td></tr>`;
      }).join('');
      const faltam = Object.values(r.situacao).filter((x) => x.status === 'NAO_CRIADO').length;
      const criadosOk = (r.criados || []).filter((c) => c.ok).length;
      const dialog = modal.painel({
        titulo: 'Modelos de mensagem na Meta',
        corpo: `
          ${criadosOk ? `<p class="small"><strong>✅ ${criadosOk} modelo(s) enviado(s) para análise da Meta. A aprovação leva de minutos a algumas horas.</strong></p>` : ''}
          <p class="small">Situação de cada modelo na sua conta do WhatsApp. Os marcados ainda não existem: o sistema cria com o texto certo e manda para análise.</p>
          <div class="tabela-rolagem"><table class="tabela-simples small"><thead><tr><th></th><th>Modelo</th><th>Situação</th></tr></thead><tbody>${linhas}</tbody></table></div>`,
        acoes: [
          ...(faltam ? [{ texto: 'Criar os marcados', classe: 'btn-primary', aoClicar: () => {} }] : []),
          { texto: 'Atualizar', aoClicar: () => modelosMeta(null) },
        ],
      });
      // "Criar os marcados": lê as caixas antes de o painel fechar.
      const botaoCriar = dialog.querySelector('[data-acao="0"]');
      if (faltam && botaoCriar) {
        botaoCriar.addEventListener('click', () => {
          const ids = [...dialog.querySelectorAll('[data-criar-modelo]:checked')].map((c) => c.dataset.criarModelo);
          if (ids.length) modelosMeta(null, ids);
        }, { capture: true });
      }
    } catch (erro) {
      ui.toast(erro.message || 'Não foi possível consultar a Meta agora.', 'erro');
    } finally {
      if (botao) { botao.disabled = false; botao.textContent = textoOriginal; }
    }
  }

  async function render(container) {
    const { store, ui, config, utils, permissoes } = NutriDudu;
    const [profissionais, horarios, bloqueios, geral, servicos, consultas] = await Promise.all([
      store.list('profissionais'),
      store.list('horarios'),
      store.list('bloqueios'),
      store.get('configuracoes', 'geral'),
      store.list('servicos'),
      store.list('consultas'),
    ]);
    const agenteCfg = { ...PADRAO_AGENTE, ...((await store.get('configuracoes', 'agente')) || {}) };
    const automacoesCfg = NutriDudu.mensagensAutomaticas.configuracao((await store.get('configuracoes', 'automacoes')) || {});
    const automacoesStatus = await store.get('configuracoes', 'automacoes_status');
    const siteCfg = { ...config.AGENDAMENTO_SITE_PADRAO, ...((await store.get('configuracoes', 'agendamento_site')) || {}) };
    const podeProf = permissoes.pode('editarProfissionais');
    const nomeProf = Object.fromEntries(profissionais.map((p) => [p.id, p.nome]));
    const naNuvem = NutriDudu.nuvem.ativa();
    let equipe = null;
    let erroEquipe = '';
    if (naNuvem && permissoes.pode('gerenciarDados')) {
      try {
        equipe = await NutriDudu.nuvem.listarPerfis();
      } catch (erro) {
        erroEquipe = erro.message;
      }
    }
    const agora = new Date();

    const blocoProfissional = (prof) => {
      const tabela = ORDEM_DIAS.map((d) => {
        const periodos = horarios
          .filter((h) => h.profissionalId === prof.id && h.diaSemana === d)
          .sort((a, b) => a.inicio.localeCompare(b.inicio))
          .map((h) => `<span class="sem-quebra">${utils.escapeHtml(`${h.inicio}–${h.fim}${h.modalidade !== 'ambos' ? ` (${config.MODALIDADES[h.modalidade].toLowerCase()})` : ''}`)}</span>`);
        return `<tr><th scope="row">${config.DIAS_SEMANA[d]}</th><td>${periodos.length ? periodos.join(' e ') : '<span class="muted">Fechado</span>'}</td></tr>`;
      }).join('');
      const realiza = servicos.filter((s) => s.ativo && s.profissionalIds.includes(prof.id)).map((s) => s.nome);

      return `
        <section class="card${prof.ativo ? '' : ' inativo'}">
          <div class="prof-topo">
            <span class="ponto grande" style="background:${utils.escapeHtml(prof.cor)}"></span>
            <div class="prof-nome">
              <h3 class="card-title">${utils.escapeHtml(prof.nome)}</h3>
              <p class="muted small">${utils.escapeHtml(prof.registro)}</p>
            </div>
            <div class="prof-badges">
              ${ui.badge(config.PERFIS[prof.perfil] || prof.perfil, prof.perfil === 'admin' ? 'info' : 'neutro')}
              ${prof.ativo ? '' : ui.badge('Inativo')}
            </div>
          </div>
          <p class="small muted">Serviços: ${utils.escapeHtml(realiza.join(', ') || 'nenhum')}</p>
          <h4 class="subtitulo">Horários de atendimento</h4>
          <table class="tabela-simples">${tabela}</table>
          <div class="acoes-linha">
            ${permissoes.podeEditarHorarios(prof.id) && prof.ativo ? `<button type="button" class="btn btn-pequeno" data-horarios="${prof.id}">Editar horários</button>` : ''}
            ${podeProf ? `
              <button type="button" class="btn btn-pequeno" data-editar-prof="${prof.id}">Editar dados</button>
              <button type="button" class="btn btn-pequeno" data-ativo-prof="${prof.id}">${prof.ativo ? 'Desativar' : 'Reativar'}</button>` : ''}
          </div>
        </section>`;
    };

    const futuros = bloqueios.filter((b) => new Date(b.fim) >= agora).sort((a, b) => a.inicio.localeCompare(b.inicio));
    const passados = bloqueios.filter((b) => new Date(b.fim) < agora).sort((a, b) => b.inicio.localeCompare(a.inicio));
    const itemBloqueio = (b) => `
      <li>
        <span class="agenda-info">
          <strong>${utils.escapeHtml(b.motivo)}</strong>
          <span class="muted small">${utils.escapeHtml(descreverBloqueio(b))} · ${utils.escapeHtml(b.profissionalId ? (nomeProf[b.profissionalId] || 'Profissional removido') : 'Clínica toda')}</span>
        </span>
        ${permissoes.podeEditarBloqueios(b.profissionalId) ? `<button type="button" class="btn btn-pequeno btn-texto-perigo" data-remover-bloqueio="${b.id}">Remover</button>` : ''}
      </li>`;
    const podeCriarBloqueio = permissoes.podeEditarBloqueios(null) || profissionais.some((p) => p.ativo && permissoes.podeEditarBloqueios(p.id));

    const ordenados = [...profissionais].sort((a, b) => Number(b.ativo) - Number(a.ativo) || a.nome.localeCompare(b.nome, 'pt-BR'));

    container.innerHTML = `
      ${ui.cabecalho('Configurações', 'Profissionais, horários e regras da clínica')}

      <div class="secao-cabecalho">
        <h2 class="secao-titulo">Profissionais</h2>
        ${podeProf ? '<button type="button" class="btn btn-primary btn-pequeno" data-novo-prof>+ Novo profissional</button>' : ''}
      </div>
      <div class="grid-largo">${ordenados.map(blocoProfissional).join('')}</div>

      <section class="card">
        <div class="secao-cabecalho">
          <h2 class="card-title">Bloqueios na agenda</h2>
          ${podeCriarBloqueio ? '<button type="button" class="btn btn-pequeno" data-importar-bloqueios>Importar lista</button> <button type="button" class="btn btn-pequeno" data-novo-bloqueio>+ Novo bloqueio</button>' : ''}
        </div>
        <p class="muted small card-sub">Férias, feriados e compromissos: a agenda e o agente não oferecem esses horários.</p>
        ${futuros.length ? `<ul class="lista-simples">${futuros.map(itemBloqueio).join('')}</ul>` : ui.vazio('Nenhum bloqueio programado.')}
        ${passados.length ? `
          <details class="anteriores">
            <summary class="small">Ver ${passados.length} bloqueio(s) anterior(es)</summary>
            <ul class="lista-simples">${passados.map(itemBloqueio).join('')}</ul>
          </details>` : ''}
      </section>

      <section class="card">
        <div class="secao-cabecalho">
          <h2 class="card-title">Regras gerais</h2>
          ${permissoes.pode('editarRegras') ? '<button type="button" class="btn btn-pequeno" data-editar-regras>Editar</button>' : ''}
        </div>
        <table class="tabela-simples">
          <tr><th scope="row">Nome do consultório</th><td>${geral?.nomeClinica ? utils.escapeHtml(geral.nomeClinica) : '<span class="muted">não informado (Editar)</span>'}</td></tr>
          <tr><th scope="row">Alerta de retorno após</th><td>${geral?.diasRetornoPadrao ?? '—'} dias sem consulta e sem retorno marcado</td></tr>
          <tr><th scope="row">Cliente sumido após</th><td>${geral?.diasClienteSumido ?? '—'} dias</td></tr>
          <tr><th scope="row">Falta sem remarcação</th><td>alerta após ${geral?.diasFaltaRemarcar ?? 7} dias</td></tr>
          <tr><th scope="row">Lead parado</th><td>após ${geral?.diasLeadParado ?? 7} dias na mesma etapa</td></tr>
          <tr><th scope="row">Intervalo entre consultas</th><td>${geral?.intervaloEntreConsultasMin ?? '—'} min</td></tr>
          <tr><th scope="row">Chave Pix</th><td>${utils.escapeHtml(geral?.chavePix || '—')}</td></tr>
        </table>
      </section>

      <section class="card">
        <h2 class="card-title">Aparência</h2>
        <p class="muted small card-sub">Vale só para este navegador. O botão de lua/sol no topo troca rápido entre claro e escuro.</p>
        <div class="segmentos segmentos-form" role="radiogroup" aria-label="Tema">
          ${Object.entries(NutriDudu.tema.OPCOES).map(([v, r]) => `
            <label class="segmento-radio"><input type="radio" name="tema" value="${v}"${v === NutriDudu.tema.atual() ? ' checked' : ''}><span>${utils.escapeHtml(r)}</span></label>`).join('')}
        </div>
      </section>

      ${equipe || erroEquipe ? blocoEquipe(equipe || [], profissionais, erroEquipe) : ''}

      ${permissoes.pode('gerenciarDados') ? `
        <section class="card">
          <h2 class="card-title">Dados e backup</h2>
          <p class="muted small card-sub">No protótipo, os dados ficam só neste navegador. Faça backups regulares e guarde o arquivo em local seguro.</p>
          <p class="alerta alerta-aviso small">O arquivo de backup contém dados de saúde e fotos. Não envie por WhatsApp ou e-mail; guarde em uma pasta protegida.</p>
          <div class="acoes-linha">
            <button type="button" class="btn btn-pequeno btn-primary" data-exportar-backup>Exportar backup</button>
            <button type="button" class="btn btn-pequeno" data-importar-backup>Importar backup</button>
            ${naNuvem ? '<button type="button" class="btn btn-pequeno btn-texto-perigo" data-comecar-zero>Começar do zero…</button>' : ''}
          </div>
          ${naNuvem ? '<p class="muted small">"Começar do zero" apaga pacientes, agenda, prontuários e financeiro (por exemplo, depois do treinamento com dados de exemplo) e mantém serviços, profissionais, horários e regras.</p>' : ''}
        </section>` : ''}

      ${blocoAgente(agenteCfg, automacoesCfg.whatsappOficial === false)}
      ${blocoEmails(automacoesCfg, permissoes.pode('configurarAgente'))}
      ${blocoAutomacoes(automacoesCfg, automacoesStatus, geral)}
      ${blocoSite(siteCfg, servicos, agenteCfg)}
    `;

    const porId = (lista, id) => lista.find((x) => x.id === id);
    container.querySelector('[data-novo-prof]')?.addEventListener('click', () => abrirProfissional(null, profissionais, servicos));
    container.querySelectorAll('[data-editar-prof]').forEach((b) => b.addEventListener('click', () => abrirProfissional(porId(profissionais, b.dataset.editarProf), profissionais, servicos)));
    container.querySelectorAll('[data-ativo-prof]').forEach((b) => b.addEventListener('click', () => alternarProfissional(porId(profissionais, b.dataset.ativoProf), profissionais, consultas)));
    container.querySelectorAll('[data-horarios]').forEach((b) => b.addEventListener('click', () => abrirHorarios(porId(profissionais, b.dataset.horarios), horarios)));
    container.querySelector('[data-novo-bloqueio]')?.addEventListener('click', () => abrirBloqueio(profissionais, consultas));
    container.querySelector('[data-importar-bloqueios]')?.addEventListener('click', () => NutriDudu.importarBloqueios.abrir(profissionais, consultas));
    container.querySelectorAll('[data-remover-bloqueio]').forEach((b) => b.addEventListener('click', () => excluirBloqueio(porId(bloqueios, b.dataset.removerBloqueio))));
    container.querySelector('[data-editar-regras]')?.addEventListener('click', () => abrirRegras(geral));
    container.querySelectorAll('[name="tema"]').forEach((r) => r.addEventListener('change', () => NutriDudu.tema.definir(r.value)));
    container.querySelector('[data-exportar-backup]')?.addEventListener('click', async () => {
      const r = await NutriDudu.backup.exportar();
      ui.toast(`Backup exportado: ${r.pessoas} cadastro(s), ${r.consultas} consulta(s), ${r.fotos} foto(s).`);
    });
    container.querySelector('[data-importar-backup]')?.addEventListener('click', () => NutriDudu.backup.abrirImportacao());
    container.querySelector('[data-comecar-zero]')?.addEventListener('click', () => comecarDoZero());
    container.querySelector('[data-editar-agente]')?.addEventListener('click', () => abrirAgente(agenteCfg));
    container.querySelector('[data-alternar-agente]')?.addEventListener('click', () => salvarAgente({ ativo: !agenteCfg.ativo }, agenteCfg.ativo ? 'Assistente desligado. Novas mensagens ficam esperando a equipe.' : 'Assistente ligado.'));
    mostrarUsoAgente(container, agenteCfg);
    container.querySelector('[data-editar-automacoes]')?.addEventListener('click', () => abrirAutomacoes(automacoesCfg));
    container.querySelector('[data-rodar-automacoes]')?.addEventListener('click', (e) => rodarAutomacoes(e.currentTarget));
    container.querySelector('[data-modelos-meta]')?.addEventListener('click', (e) => modelosMeta(e.currentTarget));
    container.querySelector('[data-ver-resumo]')?.addEventListener('click', () => verResumo());
    container.querySelector('[data-editar-emails]')?.addEventListener('click', () => abrirEmails(automacoesCfg));
    container.querySelectorAll('[data-ver-modelo]').forEach((b) => b.addEventListener('click', () => verModelo(b.dataset.verModelo, automacoesCfg, geral)));
    container.querySelector('[data-editar-site]')?.addEventListener('click', () => abrirSite(siteCfg, servicos));
    container.querySelector('[data-copiar-site]')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(linkSite());
        ui.toast('Link copiado!');
      } catch (erro) {
        ui.toast('Não deu para copiar automaticamente. Selecione o link e copie.', 'info');
      }
    });
    container.querySelectorAll('[data-salvar-perfil]').forEach((b) => b.addEventListener('click', () => salvarPerfil(b.closest('[data-conta]'))));
  }

  return { titulo: 'Configurações', render, validarHorarios, validarProfissional, validarBloqueio, validarAgente, validarAutomacoes };
})();
