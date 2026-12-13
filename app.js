// Ligação com o Supabase. A chave "publishable" é pública por desenho: quem protege os dados é o login + as regras (RLS) do banco.
const CONFIG = {
  nuvem: true,
  url: 'https://kglqehhdpvllwkstvetr.supabase.co',
  chave: 'sb_publishable_npUPq1aA_CN_kWVYnmZFeg_qK1lOR0s'
};

const UI = (() => {
  const P = {
    olho:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7zM12 15a3 3 0 100-6 3 3 0 000 6', mais:'M12 5v14M5 12h14', relogio:'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2',
    inicio:'M4 11l8-7 8 7v9h-5v-6H9v6H4z', estoque:'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9',
    vender:'M5 8h14l-1 12H6zM9 8a3 3 0 016 0', revendedores:'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM3 20c0-4 3-6 6-6s6 2 6 6M16 5a3 3 0 010 6M18 14c2 .8 3 2.800 3 5',
    financeiro:'M4 7h16v12H4zM4 7l12-3v3M16 13h1', ajustes:'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4'
  };
  const icone = n => `<svg class="icone" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`;
  return {
    icone,
    metrica:(r,v='—',c='')=>`<div class="card ${c}"><div class="rotulo">${r}</div><div class="valor">${v}</div></div>`,
    vazio:(i,t,d)=>`<section class="card vazio largo">${icone(i)}<h2>${t}</h2><p>${d}</p></section>`,
    chips:(g,ops)=>`<div class="chips largo" role="group" aria-label="${g}">${ops.map((o,i)=>`<button aria-pressed="${!i}">${o}</button>`).join('')}</div>`,
    lista:(t,ls)=>`<section class="card"><h2>${t}</h2>${ls.map(l=>`<div class="linha"><span>${l}</span><span>—</span></div>`).join('')}</section>`
  };
})();

// Regras do negócio. Dinheiro sempre em centavos.
const D = (() => {
  const vazio = () => ({produtos:[],movs:[],vendas:[],pags:[],revs:[],consig:[],caixa:[],fech:[],hist:[],niveis:{baixo:5,critico:3}});
  const nome = p => p.sabor ? `${p.nome} · ${p.sabor}` : p.nome;
  const nivel = q => q <= 0 ? 'zerado' : q <= S.niveis.critico ? 'critico' : q <= S.niveis.baixo ? 'baixo' : 'ok';
  let S = vazio(), falha = false;
  try { S = {...vazio(), ...JSON.parse(localStorage.getItem('enjoy-dados') || '{}')}; } catch { falha = true; }
  const salvar = () => { try { localStorage.setItem('enjoy-dados', JSON.stringify(S)); falha = false; } catch { falha = true; } if (ouvinte) ouvinte(); };
  const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2,7);
  let relogio = null, ouvinte = null;
  const dia = (d) => !d && relogio ? relogio : (d ||= new Date(), `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`);
  const prod = i => S.produtos.find(p => p.id === i);
  const erro = m => { throw new Error(m); };
  const inteiro = q => Number.isInteger(q) && q >= 0 ? q : erro('Quantidade inválida.');
  const log = t => S.hist.push({data:dia(), texto:t});
  const soma = (l, f) => l.reduce((a, x) => a + f(x), 0);
  const total = v => soma(v.itens, i => i.q * i.preco);
  const cmv = v => soma(v.itens, i => i.q * i.custo);
  const pago = v => soma(S.pags.filter(p => p.vendaId === v.id && !p.cancelado), p => p.valor);
  const mover = (p, tipo, q, extra = {}) => { p.qtd += q; S.movs.push({id:id(), data:dia(), pid:p.id, nome:nome(p), tipo, q, custo:p.custo, ...extra}); };
  const media = (p, q, custo) => { p.custo = Math.round((p.qtd * p.custo + q * custo) / (p.qtd + q)); };

  function salvarProduto(dados) {
    if (!dados.nome) erro('Informe o nome.');
    const p = prod(dados.id);
    if (p) Object.assign(p, dados, {qtd:p.qtd});
    else S.produtos.push({...dados, id:id(), qtd:0});
    salvar();
  }
  // Cria um registro por sabor. Preços, linha e foto são os mesmos no grupo.
  function salvarGrupo(grupo, base, sabores) {
    if (!base.nome) erro('Informe o nome.');
    const atuais = S.produtos.filter(p => (p.grupo || p.id) === grupo);
    atuais.forEach(p => Object.assign(p, base, {grupo, foto:base.foto || p.foto}));
    const tem = new Set(atuais.map(p => (p.sabor || '').toLowerCase()));
    const novos = sabores.filter(s => !tem.has(s.toLowerCase()) && tem.add(s.toLowerCase()));
    if (!atuais.length && !novos.length) novos.push('');
    const g = grupo || id(), foto = base.foto || atuais[0]?.foto;
    const custo = base.custo ?? atuais[0]?.custo ?? 0;
    novos.forEach(sabor => S.produtos.push({...base, custo, foto, id:id(), grupo:g, sabor, ativo:true, qtd:0}));
    salvar();
  }
  // Correção de contagem: não mexe no caixa nem no lucro.
  function corrigir(pid, qtd) {
    const p = prod(pid); inteiro(qtd);
    if (qtd !== p.qtd) { mover(p, 'correção', qtd - p.qtd); salvar(); }
  }
  function estoque(pid, tipo, q, custo, pagou, motivo) {
    const p = prod(pid); inteiro(q);
    if (tipo === 'entrada') {
      if (!q) erro('Informe a quantidade.');
      const cid = id(), antes = p.custo;
      media(p, q, custo); mover(p, tipo, q, {custo, custoAntes:antes, caixaId: pagou ? cid : undefined});
      if (pagou) S.caixa.push({id:cid, data:dia(), tipo:'saida', cat:'Compra de mercadorias', valor:q*custo, desc:nome(p)});
    } else if (tipo === 'ajuste') {
      if (!motivo) erro('Informe o motivo.');
      mover(p, tipo, q - p.qtd, {motivo});
    } else {
      if (!q || q > p.qtd) erro('Quantidade maior que o estoque ou zerada.');
      if (!motivo) erro('Informe o motivo.');
      mover(p, tipo, -q, {motivo});
    }
    salvar();
  }
  // itens: [{pid,q}]
  function montar(itens, tipo) {
    if (!itens.length) erro('Carrinho vazio.');
    return itens.map(({pid,q}) => {
      const p = prod(pid); inteiro(q);
      if (!q || q > p.qtd) erro(`Estoque insuficiente: ${nome(p)}.`);
      return {pid, nome:nome(p), q, custo:p.custo, preco: tipo === 'revenda' ? p.revenda : p.venda};
    });
  }
  function receber(vendaId, valor, forma) {
    const v = S.vendas.find(x => x.id === vendaId);
    if (!(valor > 0) || valor > total(v) - pago(v)) erro('Valor maior que o pendente ou zerado.');
    S.pags.push({id:id(), vendaId, data:dia(), valor, forma}); salvar();
  }
  // Registrar algo em dia que já passou: tudo (venda, pagamento, movimento) leva essa data.
  function noDia(data, fn) {
    if (!data || data === dia()) return fn();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) erro('Data inválida.');
    if (data > dia()) erro('Essa data ainda não chegou.');
    if (S.fech.some(f => f.data === data)) erro('Esse dia já foi fechado. Reabra o dia no Financeiro para lançar.');
    const antes = relogio; relogio = data;
    try { return fn(); } finally { relogio = antes; }
  }
  function vender(o) { return noDia(o.data, () => vender_(o)); }
  function vender_({itens, tipo, revId, cliente, obs, forma, paga}) {
    const v = {id:id(), data:dia(), tipo, revId:revId || null, cliente, obs, itens:montar(itens, tipo)};
    v.itens.forEach(i => mover(prod(i.pid), 'venda', -i.q, {vendaId:v.id}));
    S.vendas.push(v);
    if (paga && total(v)) receber(v.id, total(v), forma);
    salvar(); return v;
  }
  function consignar(revId, itens) {
    const l = montar(itens, 'revenda');
    l.forEach(i => mover(prod(i.pid), 'consignação', -i.q));
    S.consig.push({id:id(), data:dia(), revId, itens:l.map(i => ({...i, vend:0, dev:0}))}); salvar();
  }
  const aberto = i => i.q - i.vend - i.dev;
  // linhas: [{cid,idx,vend,dev}]
  function levantamento(revId, linhas, valor, forma) {
    if (S.vendas.some(v => v.revId === revId && v.acerto && !v.cancelada && v.data === dia())) erro('Já existe levantamento hoje. Estorne para corrigir.');
    const uso = linhas.filter(l => l.vend || l.dev);
    if (!uso.length) erro('Informe vendidos ou devolvidos.');
    uso.forEach(l => { inteiro(l.vend); inteiro(l.dev); if (l.vend + l.dev > aberto(S.consig.find(c => c.id === l.cid).itens[l.idx])) erro('Quantidade maior que a consignada.'); });
    const v = {id:id(), data:dia(), tipo:'revenda', revId, itens:[], acerto:[]};
    const previsto = soma(uso, l => l.vend * S.consig.find(c => c.id === l.cid).itens[l.idx].preco);
    if (valor < 0 || valor > previsto) erro('Pagamento maior que o valor do levantamento. Pendências antigas são recebidas na própria venda.');
    uso.forEach(l => {
      const i = S.consig.find(c => c.id === l.cid).itens[l.idx], p = prod(i.pid);
      i.vend += l.vend; i.dev += l.dev;
      if (l.vend) v.itens.push({pid:i.pid, nome:i.nome, q:l.vend, custo:i.custo, preco:i.preco});
      if (l.dev) { media(p, l.dev, i.custo); mover(p, 'devolução', l.dev, {custo:i.custo, vendaId:v.id}); }
      v.acerto.push(l);
    });
    S.vendas.push(v);
    if (valor) receber(v.id, valor, forma);
    salvar();
  }
  function estornar(vendaId, motivo) {
    const v = S.vendas.find(x => x.id === vendaId);
    if (v.cancelada) return; if (!motivo) erro('Informe o motivo.');
    if (v.acerto) {
      v.acerto.forEach(l => { if (l.dev > prod(S.consig.find(c => c.id === l.cid).itens[l.idx].pid).qtd) erro('Os itens devolvidos já saíram do estoque.'); });
      v.acerto.forEach(l => {
        const i = S.consig.find(c => c.id === l.cid).itens[l.idx];
        i.vend -= l.vend; i.dev -= l.dev;
        if (l.dev) mover(prod(i.pid), 'estorno', -l.dev);
      });
    } else v.itens.forEach(i => { const p = prod(i.pid); media(p, i.q, i.custo); mover(p, 'estorno', i.q, {custo:i.custo}); });
    v.cancelada = true;
    S.pags.filter(p => p.vendaId === v.id).forEach(p => p.cancelado = true);
    log(`Estorno de ${(total(v)/100).toFixed(2)} (venda de ${v.data}): ${motivo}`); salvar();
    return 'Venda estornada. ' + (v.acerto ? '' : v.itens.map(i => `${i.nome}: voltou ${i.q}, agora ${prod(i.pid).qtd}.`).join(' '));
  }
  function lancar(tipo, cat, valor, desc, data) { return noDia(data, () => lancar_(tipo, cat, valor, desc)); }
  function lancar_(tipo, cat, valor, desc) {
    if (!(valor > 0)) erro('Informe o valor.');
    S.caixa.push({id:id(), data:dia(), tipo, cat, valor, desc}); salvar();
  }
  // DESFAZER: nada some. O item fica marcado como desfeito e continua no histórico.
  const fechado = data => { if (S.fech.some(f => f.data === data)) erro('Esse dia já foi fechado. Reabra o dia no Financeiro antes de desfazer.'); };
  function desfazer(tipo, ident, motivo = '') {
    if (tipo === 'caixa') {
      const c = S.caixa.find(x => x.id === ident); if (!c || c.cancelado) erro('Lançamento não encontrado ou já desfeito.');
      if (c.cat === 'Compra de mercadorias') erro('Para desfazer uma compra, desfaça a entrada no estoque.');
      fechado(c.data); c.cancelado = true; c.motivoDesfeito = motivo; log(`Desfeito: ${c.tipo === 'saida' ? 'despesa' : 'receita'} de ${(c.valor/100).toFixed(2)} (${c.cat}) de ${c.data}${motivo ? ': ' + motivo : ''}`);
      salvar(); return 'Lançamento desfeito.';
    }
    if (tipo === 'pag') {
      const g = S.pags.find(x => x.id === ident); if (!g || g.cancelado) erro('Pagamento não encontrado ou já desfeito.');
      fechado(g.data); g.cancelado = true; log(`Desfeito: pagamento de ${(g.valor/100).toFixed(2)} (${g.forma}) de ${g.data}${motivo ? ': ' + motivo : ''}`);
      salvar(); return 'Pagamento desfeito. O valor voltou a ficar pendente.';
    }
    if (tipo === 'mov') {
      const i = S.movs.findIndex(x => x.id === ident), m = S.movs[i];
      if (!m || m.desfeito) erro('Movimento não encontrado ou já desfeito.');
      if (!['entrada','perda','saída','ajuste','correção'].includes(m.tipo)) erro('Para desfazer uma venda, use Estornar na própria venda.');
      fechado(m.data);
      const p = prod(m.pid);
      if (p.qtd - m.q < 0) erro('Não dá para desfazer: parte dessas unidades já foi vendida ou retirada.');
      if (m.tipo === 'entrada') {
        if (m.custoAntes != null && !S.movs.slice(i + 1).some(x => x.pid === m.pid && x.tipo === 'entrada' && !x.desfeito)) p.custo = m.custoAntes;
        const c = m.caixaId && S.caixa.find(x => x.id === m.caixaId); if (c) c.cancelado = true;
      }
      m.desfeito = true; mover(p, 'desfazer', -m.q, {ref:m.id, motivo});
      log(`Desfeito: ${m.tipo} de ${m.q > 0 ? '+' : ''}${m.q} em ${nome(p)} (${m.data})${motivo ? ': ' + motivo : ''}`);
      salvar(); return `Desfeito. ${nome(p)} agora tem ${p.qtd} un.`;
    }
    erro('Não sei desfazer isso.');
  }
  function resumo(de = '0000', ate = '9999') {
    const no = x => x.data >= de && x.data <= ate;
    const vs = S.vendas.filter(v => no(v) && !v.cancelada), pg = S.pags.filter(p => no(p) && !p.cancelado), cx = S.caixa.filter(c => no(c) && !c.cancelado);
    const fat = soma(vs, total), custo = soma(vs, cmv);
    const despesas = soma(cx.filter(c => c.tipo === 'saida' && c.cat !== 'Compra de mercadorias'), c => c.valor);
    const perdas = -soma(S.movs.filter(m => no(m) && ['perda','saída','ajuste'].includes(m.tipo) && !m.desfeito), m => m.q * m.custo);
    const entradas = soma(pg, p => p.valor) + soma(cx.filter(c => c.tipo === 'receita'), c => c.valor);
    const saidas = soma(cx.filter(c => c.tipo === 'saida'), c => c.valor);
    const formas = {}; pg.forEach(p => formas[p.forma] = (formas[p.forma] || 0) + p.valor);
    return {vendas:vs, n:vs.filter(v => v.itens.length).length, fat, direto:soma(vs.filter(v => v.tipo === 'direta'), total), revenda:soma(vs.filter(v => v.tipo === 'revenda'), total),
      cmv:custo, bruto:fat-custo, despesas, perdas, liquido:fat-custo-despesas-perdas, entradas, saidas, caixa:entradas-saidas, formas,
      pendente:soma(vs, v => total(v) - pago(v))};
  }
  function fechar(d = dia()) {
    if (d > dia()) erro('Esse dia ainda não chegou.');
    if (S.fech.some(f => f.data === d)) erro('O dia já foi fechado.');
    const r = resumo(d, d); delete r.vendas;
    S.fech.push({data:d, r}); salvar();
  }
  function reabrir(motivo, d = dia()) {
    if (!motivo) erro('Informe o motivo.');
    S.fech = S.fech.filter(f => f.data !== d); log(`Fechamento de ${d} reaberto: ${motivo}`); salvar();
  }
  // Conferência: o estoque de cada sabor tem que bater com o histórico e com as vendas.
  function auditar() {
    const pr = [], soma_ = (l, f) => l.reduce((a, x) => a + f(x), 0);
    S.produtos.forEach(p => {
      const ms = S.movs.filter(m => m.pid === p.id), total_ = soma_(ms, m => m.q);
      if (total_ !== p.qtd) pr.push(`${nome(p)}: o estoque mostra ${p.qtd}, mas o histórico soma ${total_}.`);
      if (!S.consig.length) {
        const baixas = -soma_(ms.filter(m => m.tipo === 'venda' || m.tipo === 'estorno'), m => m.q);
        const vendidas = soma_(S.vendas.filter(v => !v.cancelada), v => soma_(v.itens.filter(i => i.pid === p.id), i => i.q));
        if (baixas !== vendidas) pr.push(`${nome(p)}: as vendas ativas somam ${vendidas} un., mas o estoque baixou ${baixas}.`);
      }
    });
    return pr;
  }
  return {noDia, desfazer, auditar, get S(){return S}, get falha(){return falha}, dia, id, prod, total, cmv, pago, soma, aberto, salvar, salvarProduto, salvarGrupo, corrigir, nome, nivel, estoque, vender, receber, consignar, levantamento, estornar, lancar, resumo, fechar, reabrir,
    restaurar(t) { const n = JSON.parse(t); if (!Array.isArray(n.produtos) || !Array.isArray(n.vendas)) erro('Backup inválido.'); S = {...vazio(), ...n}; salvar(); },
    apagar() { S = vazio(); salvar(); },
    // nuvem: carregar o que veio do servidor sem avisar o ouvinte (não é uma alteração local)
    trocar(n) { S = {...vazio(), ...n}; try { localStorage.setItem('enjoy-dados', JSON.stringify(S)); falha = false; } catch { falha = true; } },
    aoSalvar(f) { ouvinte = f; },
    temDados() { return S.produtos.length > 0 || S.vendas.length > 0 || S.caixa.length > 0; }};
})();
if (typeof module !== 'undefined') module.exports = D;

// Login e sincronização com o Supabase (sem biblioteca: só fetch, para ficar leve no celular).
// Os dados da loja ficam numa linha da tabela "dados" (uma por conta). O banco só entrega a linha ao dono.
const Nuvem = (() => {
  const C = CONFIG, KS = 'enjoy-sessao', KV = 'enjoy-versao', KP = 'enjoy-pendente';
  const ls = {
    ler: k => { try { return localStorage.getItem(k); } catch { return null; } },
    por: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} }
  };
  let sess = null, versao = ls.ler(KV), timer = null, ocupado = false, estado = 'ok', hora = '', msgErro = '', cbMudou = () => {};
  const pendente = () => ls.ler(KP) === '1';
  const mudou = () => { try { cbMudou(); } catch {} };

  async function req(path, {metodo = 'GET', corpo, token, extra = {}} = {}) {
    const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 20000);
    try {
      const r = await fetch(C.url + path, {method: metodo, signal: ctrl.signal, body: corpo ? JSON.stringify(corpo) : undefined,
        headers: {apikey: C.chave, 'Content-Type': 'application/json', ...(token ? {Authorization: 'Bearer ' + token} : {}), ...extra}});
      const txt = await r.text(); let j = null; try { j = txt ? JSON.parse(txt) : null; } catch {}
      return {ok: r.ok, status: r.status, j};
    } finally { clearTimeout(t); }
  }
  const guardarSessao = j => {
    sess = {at: j.access_token, rt: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000, uid: j.user && j.user.id || (sess && sess.uid), email: j.user && j.user.email || (sess && sess.email)};
    ls.por(KS, JSON.stringify(sess));
  };
  // Devolve um token válido; renova se estiver perto de vencer. Lança 'sessao' se o login não vale mais.
  async function token() {
    if (!sess) throw new Error('sessao');
    if (sess.exp - Date.now() > 60000) return sess.at;
    const r = await req('/auth/v1/token?grant_type=refresh_token', {metodo: 'POST', corpo: {refresh_token: sess.rt}});
    if (r.ok) { guardarSessao(r.j); return sess.at; }
    if (r.status >= 400 && r.status < 500) { sess = null; ls.por(KS, null); throw new Error('sessao'); }
    throw new Error('rede');
  }
  async function entrar(email, senha) {
    let r;
    try { r = await req('/auth/v1/token?grant_type=password', {metodo: 'POST', corpo: {email, password: senha}}); }
    catch { throw new Error('Sem conexão com a internet. Tente de novo.'); }
    if (!r.ok) throw new Error(r.status === 400 || r.status === 401 ? 'E-mail ou senha incorretos.' : 'Não consegui entrar agora (' + r.status + ').');
    guardarSessao(r.j);
  }
  // Traduz a resposta de erro do Supabase em algo que dá para entender (e só trata como "sessão vencida" quando é mesmo isso)
  function falhaRest(r) {
    const m = r.j && (r.j.message || r.j.error_description || r.j.msg) || '', c = r.j && r.j.code || '';
    if (r.status === 401 && /jwt|token|expired/i.test(m + c)) { sess = null; ls.por(KS, null); return new Error('sessao'); }
    if (c === '42501' || r.status === 403 || r.status === 401) return new Error('O banco recusou o acesso à tabela "dados" (' + r.status + (m ? ': ' + m : '') + '). No Supabase, rode: grant select, insert, update on public.dados to authenticated;');
    if (r.status === 404 || c === 'PGRST205' || c === '42P01') return new Error('A tabela "dados" não existe no Supabase. Rode o SQL do passo a passo.');
    if (r.status >= 500 || r.status === 429 || r.status === 408) return new Error('rede');
    return new Error('Erro do Supabase (' + r.status + (m ? ': ' + m : '') + ').');
  }
  async function baixar() {
    const t = await token();
    const r = await req('/rest/v1/dados?select=conteudo,atualizado&user_id=eq.' + encodeURIComponent(sess.uid), {token: t});
    if (!r.ok) throw falhaRest(r);
    return r.j && r.j[0] || null;
  }
  // Envia tudo. Só grava se ninguém alterou no meio (compara a versão). Devolve 'ok' ou 'conflito'.
  async function enviar() {
    const t = await token(), novo = new Date().toISOString(), conteudo = D.S;
    let r;
    if (versao == null) r = await req('/rest/v1/dados', {metodo: 'POST', token: t, extra: {Prefer: 'return=representation'}, corpo: {user_id: sess.uid, conteudo, atualizado: novo}});
    else r = await req('/rest/v1/dados?user_id=eq.' + encodeURIComponent(sess.uid) + '&atualizado=eq.' + encodeURIComponent(versao), {metodo: 'PATCH', token: t, extra: {Prefer: 'return=representation'}, corpo: {conteudo, atualizado: novo}});
    if (r.status === 409) return 'conflito';
    if (!r.ok) throw falhaRest(r);
    if (!r.j || !r.j.length) return 'conflito';
    versao = r.j[0].atualizado; ls.por(KV, versao); return 'ok';
  }
  // Outro aparelho mexeu antes: fica o que está na nuvem e o que era local é guardado como cópia.
  function adotar(linha, motivo) {
    if (motivo) ls.por('enjoy-copia-local', JSON.stringify({quando: new Date().toISOString(), dados: D.S}));
    D.trocar(linha.conteudo || {}); versao = linha.atualizado; ls.por(KV, versao); ls.por(KP, null);
  }
  async function sincronizar(quiet) {
    if (ocupado || !sess) return;
    ocupado = true; estado = 'enviando'; mudou();
    try {
      const linha = await baixar();
      if (!linha) {
        versao = null; ls.por(KV, null);
        if (D.temDados() || pendente()) { await enviar(); ls.por(KP, null); }
      } else if (pendente() && versao === linha.atualizado) {
        if (await enviar() === 'conflito') throw new Error('conflito');
        ls.por(KP, null);
      } else if (pendente() || (versao == null && D.temDados())) {
        adotar(linha, true); aviso_('Outro aparelho tinha dados mais novos. Carreguei os da nuvem e guardei uma cópia dos locais em Ajustes.');
      } else if (linha.atualizado !== versao) {
        if (!document.getElementById('dlg').open) { adotar(linha); redesenhar(); } else { estado = 'ok'; ocupado = false; setTimeout(() => sincronizar(true), 8000); return; }
      }
      estado = 'ok'; msgErro = ''; hora = new Date().toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'});
    } catch (e) {
      if (e.message === 'sessao') { estado = 'deslogado'; }
      else if (e.message === 'rede' || e.name === 'AbortError' || e instanceof TypeError) { estado = 'offline'; if (pendente() && !timer) timer = setTimeout(empurrar, 20000); }
      else { estado = 'erro'; msgErro = e.message; }
    } finally { ocupado = false; mudou(); }
    if (estado === 'deslogado') { tela_login(() => redesenhar()); }
  }
  const aviso_ = m => { try { avisar(m); } catch {} };
  const redesenhar = () => { try { desenhar(); } catch {} };
  function agendar() {
    ls.por(KP, '1'); estado = 'pendente'; mudou();
    clearTimeout(timer); timer = setTimeout(empurrar, 2000);
  }
  async function empurrar() {
    timer = null;
    if (!sess) return;
    if (ocupado) { timer = setTimeout(empurrar, 3000); return; }
    ocupado = true; estado = 'enviando'; mudou();
    try {
      let r = await enviar();
      if (r === 'conflito') {
        const linha = await baixar();
        if (linha) { adotar(linha, true); aviso_('Outro aparelho alterou os dados ao mesmo tempo. Carreguei os da nuvem e guardei uma cópia dos seus locais.'); redesenhar(); }
        else { versao = null; ls.por(KV, null); r = await enviar(); }
      }
      if (!timer) ls.por(KP, null);   // se chegou alteração nova durante o envio, o agendar() já marcou outro envio
      estado = 'ok'; msgErro = ''; hora = new Date().toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'});
    } catch (e) {
      estado = e.message === 'sessao' ? 'deslogado' : (e.message === 'rede' || e.name === 'AbortError' || e instanceof TypeError) ? 'offline' : 'erro';
      if (estado === 'erro') msgErro = e.message;
      if (estado === 'offline' || estado === 'erro') { clearTimeout(timer); timer = setTimeout(empurrar, 20000); }
    } finally { ocupado = false; mudou(); }
    if (estado === 'deslogado') tela_login(() => redesenhar());
  }
  // Tela de entrada
  function tela_login(depois, msg) {
    document.documentElement.classList.add('deslogado');
    let el = document.getElementById('login');
    if (!el) { el = document.createElement('section'); el.id = 'login'; document.body.appendChild(el); }
    el.innerHTML = `<form class="card" autocomplete="on"><span class="marca">Enjoy<i>·</i>Dubai</span><h2>Entrar</h2>
      <label>E-mail<input class="busca" name="email" type="email" autocomplete="username" inputmode="email" required></label>
      <label>Senha<input class="busca" name="senha" type="password" autocomplete="current-password" required></label>
      <p class="ruim" id="login-erro" role="alert">${msg || ''}</p><button class="primario" type="submit">Entrar</button></form>`;
    const f = el.querySelector('form'); let indo = false;
    f.onsubmit = async e => {
      e.preventDefault(); if (indo) return; indo = true;
      const bt = f.querySelector('button'), er = f.querySelector('#login-erro'); bt.disabled = true; bt.textContent = 'Entrando…'; er.textContent = '';
      try {
        await entrar(f.email.value.trim(), f.senha.value);
        bt.textContent = 'Carregando seus dados…';
        await inicioComSessao();
        el.remove(); document.documentElement.classList.remove('deslogado'); depois();
      } catch (x) { er.textContent = x.message === 'sessao' ? 'Sessão inválida. Entre de novo.' : x.message; bt.disabled = false; bt.textContent = 'Entrar'; indo = false; }
    };
  }
  // Primeiro carregamento depois de entrar: precisa trazer os dados da nuvem antes de mostrar o app
  async function inicioComSessao() {
    const antes = ls.ler('enjoy-uid');
    if (antes && antes !== sess.uid) { D.trocar({}); versao = null; ls.por(KV, null); ls.por(KP, null); }
    ls.por('enjoy-uid', sess.uid);
    let linha;
    try { linha = await baixar(); } catch (e) { if (e.message === 'rede' || e.name === 'AbortError' || e instanceof TypeError) { if (!D.temDados() && !versao) throw new Error('Sem conexão com a internet. Tente de novo.'); estado = 'offline'; return; } throw e; }
    if (!linha) { versao = null; ls.por(KV, null); if (D.temDados()) { try { await enviar(); ls.por(KP, null); } catch { agendar(); } } }
    else if (pendente() && versao === linha.atualizado) { try { if (await enviar() === 'ok') ls.por(KP, null); } catch { estado = 'offline'; } }
    else if (pendente() || (versao == null && D.temDados())) { adotar(linha, true); setTimeout(() => aviso_('Já havia dados na nuvem. Usei os da nuvem; os deste aparelho ficaram guardados como cópia.'), 600); }
    else { adotar(linha); }
    hora = new Date().toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'});
  }
  async function iniciar(pronto) {
    if (!C.nuvem) return pronto();
    try { const s = JSON.parse(ls.ler(KS)); if (s && s.rt) sess = s; } catch {}
    D.aoSalvar(() => { if (sess) agendar(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && sess) pendente() ? empurrar() : sincronizar(true); });
    addEventListener('online', () => { if (sess) pendente() ? empurrar() : sincronizar(true); });
    setInterval(() => { if (!document.hidden && sess && !pendente() && !ocupado) sincronizar(true); }, 60000);
    if (!sess) return tela_login(pronto);
    // já logado: abre na hora com os dados locais e confere a nuvem em seguida
    pronto();
    sincronizar(true);
  }
  async function sair(forcar) {
    if (pendente() && !forcar) {
      clearTimeout(timer); timer = null;
      try { if (await enviar() === 'ok') ls.por(KP, null); } catch {}
      if (pendente()) throw new Error('Há alterações que ainda não foram enviadas (sem internet?). Conecte e tente de novo, ou toque em Sair novamente para sair mesmo assim e perdê-las.');
    }
    ['enjoy-dados', KS, KV, KP, 'enjoy-copia-local', 'enjoy-uid'].forEach(k => ls.por(k, null));
    location.reload();
  }
  return {iniciar, sair, sincronizar, entrar, get ativo() { return !!C.nuvem; }, get email() { return sess && sess.email || ''; }, get pendente() { return pendente(); },
    get estado() { return estado; }, get hora() { return hora; }, get erro() { return msgErro; }, get temCopia() { return !!ls.ler('enjoy-copia-local'); },
    copia() { return ls.ler('enjoy-copia-local'); }, aoMudar(f) { cbMudou = f; },
    aviso() { return !C.nuvem ? '' : estado === 'offline' && pendente() ? 'Sem conexão: suas alterações serão enviadas quando a internet voltar.' : estado === 'erro' ? 'Não consegui salvar na nuvem: ' + msgErro : ''; }};
})();

const { icone, metrica, vazio } = UI;
const $$ = c => (c / 100).toLocaleString('pt-BR', {style:'currency', currency:'BRL'});
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const br = d => d.split('-').reverse().join('/');
const V = {canal:'tudo', oculto:false, ponto:-1, barraDia:-1, expandido:'', mes:D.dia().slice(0,7), periodo:'mes', de:D.dia(), ate:D.dia(), busca:'', filtro:'todos', tipo:'direta', cart:{}, forma:'PIX', fiado:false, cliente:'', obs:'', dataVenda:''};
const FORMAS = ['PIX','Dinheiro','Débito','Crédito'];
const NIVEIS = {baixo:'Baixo', critico:'Quase zerando', zerado:'Zerado'};
const chips = (k, ops) => `<div class="chips largo">${ops.map(([v,n]) => `<button data-set="${k}" data-v="${v}" aria-pressed="${V[k]===v}">${n}</button>`).join('')}</div>`;
const linhas = ls => ls.map(([a,b]) => `<div class="linha"><span>${a}</span><span>${b}</span></div>`).join('');
const card = (t, c, extra = '') => `<section class="card ${extra}"><h2>${t}</h2>${c}</section>`;
const contaCard = () => {
  if (!Nuvem.ativo) return '';
  const E = {ok: Nuvem.hora ? 'Tudo salvo na nuvem às ' + Nuvem.hora + '.' : 'Conectado.', enviando: 'Enviando…', pendente: 'Salvando…', offline: 'Sem internet. As alterações ficam neste aparelho e são enviadas quando voltar.', erro: 'Erro: ' + esc(Nuvem.erro), deslogado: 'Sessão expirada. Entre de novo.'};
  return card('Conta', `<p class="detalhe">${esc(Nuvem.email)}</p><p class="${Nuvem.estado === 'ok' ? 'bom' : Nuvem.estado === 'offline' || Nuvem.estado === 'erro' ? 'ruim' : 'rotulo'}">${E[Nuvem.estado] || ''}</p><div class="grade">${botao('sincronizar','Sincronizar agora','','secundario')}${botao('sair','Sair da conta','','secundario')}</div>${Nuvem.temCopia ? botao('copiaLocal','Copiar dados antigos deste aparelho','','link') : ''}`, 'largo');
};
const instalarCard = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || !('serviceWorker' in navigator) || !Nuvem.ativo ? '' :
  card('Instalar no celular', `<p class="detalhe">Coloque o ENJOY-DUBAI na tela inicial para abrir como um aplicativo, em tela cheia.</p>${botao('instalar','Instalar app','','secundario')}`, 'largo');
const botao = (a, t, i = '', c = 'primario') => `<button class="${c}" data-a="${a}" data-id="${i}">${t}</button>`;
function intervalo() {
  const h = new Date(), hoje = D.dia();
  if (V.periodo === 'hoje') return [hoje, hoje];
  if (V.periodo === 'semana') { h.setDate(h.getDate() - 6); return [D.dia(h), hoje]; }
  if (V.periodo === 'mes') return [hoje.slice(0,8) + '01', hoje];
  return [V.de, V.ate];
}
const filtroPeriodo = () => chips('periodo', [['hoje','Hoje'],['semana','7 dias'],['mes','Mês'],['livre','Período']]) +
  (V.periodo === 'livre' ? `<div class="grade largo"><input class="busca" type="date" id="de" data-set="de" value="${V.de}" aria-label="De"><input class="busca" type="date" id="ate" data-set="ate" value="${V.ate}" aria-label="Até"></div>` : '');
function grafico(titulo, vs, f) {
  const d = {}; vs.forEach(v => d[v.data] = (d[v.data] || 0) + f(v));
  const ds = Object.keys(d).sort().slice(-14), max = Math.max(1, ...ds.map(k => d[k]));
  return card(titulo, ds.length ? `<div class="barras">${ds.map(k => `<div title="${br(k)}: ${$$(d[k])}"><i style="height:${Math.max(2, d[k]/max*100)}%"></i><small>${k.slice(8)}</small></div>`).join('')}</div><p class="rotulo">Maior dia: ${$$(max)}</p>` : '<p class="rotulo">Sem vendas no período.</p>');
}
// Gráficos desenhados com os dados reais; cada ponto e barra é tocável.
function diasEntre(de, ate) {
  const l = [], d = new Date(de + 'T12:00'), fim = new Date(ate + 'T12:00');
  while (d <= fim) { l.push(D.dia(d)); d.setDate(d.getDate()+1); }
  return l.slice(-62);
}
function area(a, b, r) {
  let dias = diasEntre(a, b);
  if (dias.length < 7) { const i = new Date(b + 'T12:00'); i.setDate(i.getDate()-6); dias = diasEntre(D.dia(i), b); }
  const vals = dias.map(d => D.resumo(d,d).fat), max = Math.max(1, ...vals), n = vals.length;
  const x = i => n > 1 ? i * 320 / (n-1) : 160, y = v => 112 - v / max * 96;
  const linha = vals.map((v,i) => i ? `C${x(i-.5)},${y(vals[i-1])} ${x(i-.5)},${y(v)} ${x(i)},${y(v)}` : `M0,${y(v)}`).join('');
  const s = V.ponto >= 0 && V.ponto < n ? V.ponto : n-1;
  return `<section class="card largo grafico"><div class="rotulo">Vendas · ${br(dias[s]).slice(0,5)}</div><div class="medio sigilo">${$$(vals[s])}</div>
    <div class="plot"><svg viewBox="0 0 320 120" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C98F8F" stop-opacity=".55"/><stop offset="1" stop-color="#C98F8F" stop-opacity="0"/></linearGradient></defs>
    <path d="${linha}L320,120L0,120Z" fill="url(#g)"/><path class="traco" d="${linha}" pathLength="1"/></svg>
    <i style="left:${x(s)/3.2}%;top:${y(vals[s])/1.2}%"></i>
    <div class="toques">${dias.map((d,i)=>`<button data-a="ponto" data-id="${i}" aria-label="${br(d)}: ${$$(vals[i])}"></button>`).join('')}</div></div>
    <div class="eixo"><span>${br(dias[0]).slice(0,5)}</span><span>${br(dias[n-1]).slice(0,5)}</span></div>
    <p class="rotulo">No período: <b class="sigilo">${$$(r.fat)}</b> · venda ${$$(r.direto)} · revenda ${$$(r.revenda)}</p></section>`;
}
function barras() {
  const i0 = new Date(); i0.setDate(i0.getDate()-6);
  const dias = diasEntre(D.dia(i0), D.dia()), vals = dias.map(d => D.resumo(d,d).bruto), max = Math.max(1, ...vals);
  const s = V.barraDia >= 0 ? V.barraDia : 6;
  return `<section class="card largo"><div class="rotulo">Lucro bruto · últimos 7 dias</div><div class="medio sigilo">${$$(vals[s])}</div><div class="colunas">${dias.map((d,i)=>`<button data-a="coluna" data-id="${i}" aria-pressed="${i===s}" aria-label="${br(d)}: ${$$(vals[i])}"><i style="height:${Math.max(6, vals[i]/max*100)}%"></i><small>${new Date(d+'T12:00').toLocaleDateString('pt-BR',{weekday:'short'}).slice(0,3)}</small></button>`).join('')}</div></section>`;
}
const baixo = () => D.S.produtos.filter(p => p.ativo && D.nivel(p.qtd) !== 'ok').sort((a,b) => a.qtd - b.qtd);
const investido = () => D.soma(D.S.produtos, p => p.qtd * p.custo);
const listaVendas = vs => vs.slice().reverse().slice(0,15).map(v => `<button class="item" data-a="venda" data-id="${v.id}"><span>${esc(v.cliente) || (v.tipo==='revenda'?'Revenda':'Cliente')}<br><small class="rotulo">${br(v.data)}${D.total(v)>D.pago(v)?' · pendente':''}</small></span><span>${$$(D.total(v))}</span></button>`).join('') || '<p class="rotulo">Nenhuma venda.</p>';
function grupos(lista) {
  const g = new Map();
  lista.forEach(p => { const k = p.grupo || p.id; g.has(k) || g.set(k, []); g.get(k).push(p); });
  return [...g];
}
const capa = p => p.foto ? `<img src="${esc(p.foto)}" alt="">` : `<span class="semfoto">${icone('estoque')}</span>`;
const selo = p => `<i class="ponto ${D.nivel(p.qtd)}"></i>`;
function listaProdutos() {
  const l = D.S.produtos.filter(p => D.nome(p).toLowerCase().includes(V.busca.toLowerCase()) && (V.filtro === 'inativos' ? !p.ativo : p.ativo) && (V.filtro !== 'baixo' || D.nivel(p.qtd) !== 'ok'));
  return grupos(l).map(([k, ps]) => { const p = ps[0]; return `<section class="card"><button class="produto" data-a="editarGrupo" data-id="${k}">${capa(p)}<span><b>${esc(p.nome)}</b><br><small class="rotulo">${esc(p.categoria)}<br>venda ${$$(p.venda)} · revenda ${$$(p.revenda)}<br>Editar ou adicionar sabor</small></span></button>${ps.map(x => `<div class="linha sabor"><button class="nomesabor" data-a="produto" data-id="${x.id}">${selo(x)}${esc(x.sabor || 'Único')}</button><span class="qtd"><button class="passo" data-a="tirar" data-id="${x.id}" aria-label="Menos 1">−</button><button class="numero" data-a="digitar" data-id="${x.id}" aria-label="Digitar quantidade">${x.qtd}</button><button class="passo" data-a="por" data-id="${x.id}" aria-label="Mais 1">+</button></span></div>`).join('')}</section>`; }).join('') || vazio('estoque','Nenhum produto','Toque em Novo produto para cadastrar.');
}
function totaisCarrinho() {
  let t = 0, c = 0;
  for (const [i,q] of Object.entries(V.cart)) { const p = D.prod(i); if (p) { t += q * (V.tipo === 'revenda' ? p.revenda : p.venda); c += q * p.custo; } }
  return [t, t - c];
}
const aReceber = () => D.S.vendas.filter(v => !v.cancelada && D.total(v) > D.pago(v));

const TELAS = {
  inicio:{nome:'Início', titulo:'Olá', html:() => {
    const [a,b] = intervalo(), r = D.resumo(a,b), mes = D.resumo(D.dia().slice(0,8)+'01', D.dia()), pend = aReceber();
    const m = new Date(); m.setDate(0); const ant = D.resumo(D.dia(m).slice(0,8)+'01', D.dia(m)).fat;
    const var_ = ant ? (mes.fat/ant-1)*100 : null;
    const [inteiro, centavos] = $$(mes.fat).split(',');
    const acao = (attr, ic, nome) => `<button ${attr}><span>${icone(ic)}</span>${nome}</button>`;
    return `<section class="heroi largo"><div class="rotulo">Faturamento do mês <button data-a="olho" class="olho" aria-label="Ocultar ou mostrar valores">${icone('olho')}</button></div>
      <div class="gigante sigilo">${inteiro}<span>,${centavos}</span></div>
      <div class="tendencia ${var_ < 0 ? 'ruim' : 'bom'}">${var_ === null ? '<span class="rotulo">Sem vendas no mês anterior</span>' : `${var_ < 0 ? '↘' : '↗'} ${Math.abs(var_).toFixed(0)}% <span class="rotulo">vs. mês anterior inteiro</span>`}</div>
      <div class="namao">${mes.caixa < 0 ? 'Dinheiro a menos no mês' : 'Dinheiro a mais no mês'}: <b class="sigilo ${mes.caixa < 0 ? 'ruim' : 'bom'}">${mes.caixa < 0 ? '− ' : '+ '}${$$(Math.abs(mes.caixa))}</b></div></section>
    <nav class="acoes largo">${acao('data-ir="vender"','vender','Vender')}${acao('data-ir="estoque"','estoque','Estoque')}${acao('data-a="despesa"','mais','Despesa')}${acao(`data-a="dia" data-id="${D.dia()}"`,'financeiro','Fechar dia')}</nav>
    ${pend.length ? `<button class="banner largo" data-a="fiados"><span>${icone('relogio')}</span><span><b class="sigilo">${$$(D.soma(pend,v=>D.total(v)-D.pago(v)))} em fiado</b><small>${pend.length} pendência${pend.length>1?'s':''} · toque para receber</small></span></button>` : ''}` +
    filtroPeriodo() + area(a,b,r) + barras() +
    `<div class="grade largo">${[['Lucro líquido',r.liquido],['Recebido',r.entradas],['Despesas',r.despesas],['Investido no estoque',investido()]].map(([n,v])=>metrica(n,`<span class="sigilo">${$$(v)}</span>`)).join('')}</div>` +
    `<button class="card largo estoquetotal" data-a="estoqueTotal"><span><small class="rotulo">Em estoque agora</small><b class="sigilo">${D.soma(D.S.produtos.filter(p=>p.ativo), p=>p.qtd)} unidades</b></span><span class="rotulo">${D.S.produtos.filter(p=>p.ativo).length} itens ›</span></button>` +
    card('Níveis de estoque', `<div class="niveis">${Object.entries(NIVEIS).map(([k,n])=>`<div class="${k}"><b>${baixo().filter(p=>D.nivel(p.qtd)===k).length}</b><small>${n}</small></div>`).join('')}</div>` + (baixo().length ? linhas(baixo().slice(0,6).map(p=>[selo(p)+esc(D.nome(p)),p.qtd+' un.'])) : '<p class="rotulo">Tudo em dia.</p>'), 'largo') +
    card('Últimas vendas', listaVendas(D.S.vendas.filter(v=>!v.cancelada).slice(-5)), 'largo');
  }},
  estoque:{nome:'Estoque', html:() =>
    `<div class="largo">${botao('novoProduto','Novo produto')}</div><input class="busca largo" id="busca" type="search" placeholder="Buscar produto" aria-label="Buscar produto" value="${esc(V.busca)}">` +
    chips('filtro',[['todos','Ativos'],['baixo','Estoque baixo'],['inativos','Inativos']]) +
    `<div class="grade largo">${metrica('Valor investido',$$(investido()))}${metrica('Unidades em estoque',D.soma(D.S.produtos.filter(p=>p.ativo),p=>p.qtd))}${metrica('Produtos',grupos(D.S.produtos.filter(p=>p.ativo)).length)}${metrica('Sabores cadastrados',D.S.produtos.filter(p=>p.ativo).length)}</div><div class="largo pilha" id="produtos">${listaProdutos()}</div>` +
    card('Movimentações', D.S.movs.length ? linhas(D.S.movs.slice(-15).reverse().map(m=>[`${esc(m.nome)}<br><small class="rotulo">${br(m.data)} · ${m.tipo}${m.motivo?' · '+esc(m.motivo):''}</small>`, (m.q>0?'+':'')+m.q])) : '<p class="rotulo">Nada ainda.</p>', 'largo')},
  vender:{nome:'Vender', html:() => {
    const gs = grupos(D.S.produtos.filter(p => p.ativo)), [t,l] = totaisCarrinho();
    const fiados = aReceber(), preco = p => $$(V.tipo==='revenda'?p.revenda:p.venda);
    return (fiados.length ? `<button class="fiados largo" data-a="fiados"><span>Fiados a receber (${fiados.length})</span><b>${$$(D.soma(fiados,v=>D.total(v)-D.pago(v)))} ›</b></button>` : '') +
    chips('tipo',[['direta','Venda'],['revenda','Revenda']]) +
    (gs.length ? `<div class="largo pilha">${gs.map(([k,ps]) => {
      const p = ps[0], aberto = V.expandido === k, n = D.soma(ps, x => V.cart[x.id] || 0);
      return `<section class="card mini"><button class="produto" data-a="expandir" data-id="${k}" aria-expanded="${aberto}">${capa(p)}<span><b>${esc(p.nome)}</b><br><small class="rotulo">${esc(p.categoria)}</small></span>${n?`<em>${n}</em>`:''}<span class="seta">${aberto?'−':'+'}</span></button>${aberto ? `<p class="rotulo">${preco(p)} cada</p>` + ps.map(x=>`<div class="linha sabor"><span>${selo(x)}${esc(x.sabor||'Único')} <small class="rotulo">${x.qtd} un.</small></span><span class="qtd">${botao('menos','−',x.id,'passo')}<b>${V.cart[x.id]||0}</b>${botao('mais','+',x.id,'passo')}</span></div>`).join('') : ''}</section>`;
    }).join('')}</div>` : vazio('vender','Sem produtos','Cadastre produtos no Estoque.')) +
    chips('forma', FORMAS.map(f=>[f,f])) +
    `<label class="marcar largo"><input type="checkbox" id="fiado" ${V.fiado?'checked':''}> Ficou pendente (fiado)</label>
    <input class="busca largo" id="cliente" data-set="cliente" placeholder="Nome ou observação (opcional)" aria-label="Nome ou observação" value="${esc(V.cliente)}">` +
    card('Resumo', linhas([['Total',$$(t)],['Lucro estimado',$$(l)]]) + botao('finalizar',V.tipo==='revenda'?'Finalizar revenda':'Finalizar venda'), 'largo');
  }},
  financeiro:{nome:'Financeiro', html:() => {
    const [ano, mes] = V.mes.split('-').map(Number), n = new Date(ano, mes, 0).getDate(), inicio = new Date(ano, mes-1, 1).getDay();
    const dias = Array.from({length:n}, (_, i) => { const d = `${V.mes}-${String(i+1).padStart(2,'0')}`; return {d, r:D.resumo(d,d)}; });
    const max = Math.max(1, ...dias.map(x => x.r.liquido));
    const titulo = new Date(ano, mes-1, 1).toLocaleDateString('pt-BR', {month:'long', year:'numeric'});
    const m = D.resumo(V.mes+'-01', V.mes+'-31');
    const dv = V.dataVenda || D.dia(), hj = D.resumo(dv, dv);
    const faixa = `<div class="minis largo" aria-label="Resumo do dia"><div><small>${dv === D.dia() ? 'Faturado hoje' : 'Faturado ' + br(dv).slice(0,5)}</small><b class="sigilo">${$$(hj.fat)}</b></div><div><small>Lucro líquido</small><b class="sigilo ${hj.liquido < 0 ? 'ruim' : ''}">${$$(hj.liquido)}</b></div><div><small>Despesas</small><b class="sigilo">${$$(hj.despesas)}</b></div></div>`;
    return faixa + `<section class="card largo"><div class="mes">${botao('mesAnt','‹','','passo')}<h2>${titulo}</h2>${botao('mesProx','›','','passo')}</div>
    <div class="cal">${['D','S','T','Q','Q','S','S'].map(x=>`<small>${x}</small>`).join('')}${'<span></span>'.repeat(inicio)}${dias.map(({d,r},i) => {
      const v = r.liquido, forca = v > 0 ? Math.round(18 + 82 * v / max) : 0;
      return `<button data-a="dia" data-id="${d}" class="${v<0?'negativo':''}${forca>55?' forte':''}${d===D.dia()?' hoje':''}" style="${forca?`background:color-mix(in srgb,var(--rose-forte) ${forca}%,transparent)`:''}" aria-label="${br(d)}: resultado ${$$(v)}">${i+1}${D.S.fech.some(f=>f.data===d)?'<i>✓</i>':''}</button>`;
    }).join('')}</div>
    <p class="rotulo">Cor mais forte = melhor resultado. Borda vermelha = prejuízo. ✓ = dia fechado.</p>
    ${linhas([['Resultado do mês',$$(m.liquido)],['Saldo de caixa',$$(D.resumo().caixa)]])}</section>
    <div class="acoes3 largo"><button data-a="despesa"><i>−</i>Despesa</button><button data-a="receita"><i>+</i>Receita</button><button data-a="atividade"><i>↶</i>Desfazer</button></div>
    <div class="largo">${'<button class="primario" data-ir="relatorio">Ver relatório do mês</button>'}<button class="link retro" data-a="stories">▶ Retrospectiva de ${new Date(ano, mes-1, 1).toLocaleDateString('pt-BR', {month:'long'})}</button></div>`;
  }},
  ajustes:{nome:'Ajustes', html:() =>
    `<section class="card largo tema"><h2>Aparência</h2><div class="chips">${[['auto','Automático'],['light','Claro'],['dark','Escuro']].map(([v,n])=>`<button data-tema="${v}" aria-pressed="${v===temaAtual()}">${n}</button>`).join('')}</div></section>` +
    contaCard() + instalarCard() +
    card('Níveis de estoque', `<p class="detalhe">Zerado fica vermelho. Ajuste os outros dois limites.</p>${linhas([[`<i class="ponto baixo"></i>Baixo: até ${D.S.niveis.baixo}`,''],[`<i class="ponto critico"></i>Quase zerando: até ${D.S.niveis.critico}`,''],['<i class="ponto zerado"></i>Zerado: 0','']])}${botao('niveis','Alterar limites')}`, 'largo') +
    card('Conferir estoque', `<p class="detalhe">Verifica se o estoque de cada sabor bate com o histórico de entradas, vendas e estornos.</p>${botao('conferir','Conferir estoque','','secundario')}`, 'largo') +
    card('Seus dados', `<p class="detalhe">${Nuvem.ativo ? 'Seus dados ficam salvos na nuvem, na sua conta. Mesmo assim, é bom guardar uma cópia de vez em quando.' : 'Prévia de teste: os dados ficam só neste navegador e podem se perder. Faça backup.'}</p>${D.falha?'<p class="ruim">Este navegador não está salvando os dados.</p>':''}<div class="grade">${botao('backup','Copiar backup')}${botao('restaurar','Restaurar')}</div>${botao('apagar','Apagar tudo','','secundario')}`, 'largo')}
};

// Relatório do mês: tela própria, aberta pelo Financeiro.
TELAS.relatorio = {nome:'Relatório', oculto:true, html:() => {
  const [ano, mes] = V.mes.split('-').map(Number), hoje = D.dia(), atual = V.mes === hoje.slice(0,7);
  const total = new Date(ano, mes, 0).getDate(), n = atual ? Number(hoje.slice(8)) : total;
  const data = (m, i) => `${m}-${String(i).padStart(2,'0')}`;
  const r = D.resumo(data(V.mes,1), data(V.mes,31));
  const dias = Array.from({length:n}, (_, i) => ({d:data(V.mes,i+1), r:D.resumo(data(V.mes,i+1), data(V.mes,i+1))}));
  const comVenda = dias.filter(x => x.r.fat > 0), compras = D.soma(D.S.caixa.filter(c => c.cat === 'Compra de mercadorias' && !c.cancelado && c.data.startsWith(V.mes)), c => c.valor);
  const titulo = new Date(ano, mes-1, 1).toLocaleDateString('pt-BR', {month:'long', year:'numeric'});
  const ant = D.dia(new Date(ano, mes-2, 1)).slice(0,7), a = D.resumo(data(ant,1), data(ant, atual ? n : 31));
  const dm = d => br(d).slice(0,5), pct = (v, t) => t ? Math.round(v / t * 100) : 0;
  const topo = `<div class="mes largo">${botao('mesAnt','‹','','passo')}<h2>${titulo}</h2>${botao('mesProx','›','','passo')}</div>`;
  const voltar = `<button class="secundario largo" data-ir="financeiro">Voltar ao Financeiro</button>`;
  const barra = (rotulo, v, max, cls = '') => `<div class="hbarra ${cls}"><div><span>${rotulo}</span><b>${$$(v)}</b></div><i style="width:${v ? Math.min(100, Math.max(3, Math.abs(v) / (max || 1) * 100)) : 0}%"></i></div>`;
  const bloco = (rotulo, valor, nota = '') => `<div class="card"><div class="rotulo">${rotulo}</div><div class="valor">${valor}</div>${nota ? `<small class="rotulo">${nota}</small>` : ''}</div>`;
  const filtro = chips('canal', [['tudo','Tudo'],['direta','Vendas'],['revenda','Revendas']]);
  // Cada canal só com o que é dele. Despesas e perdas não pertencem a um canal.
  const canal = t => {
    const vs = r.vendas.filter(v => v.tipo === t && v.itens.length), fat = D.soma(vs, D.total), custo = D.soma(vs, D.cmv);
    const un = D.soma(vs, v => D.soma(v.itens, i => i.q));
    return {vs, fat, custo, un, n:vs.length, lucro:fat-custo, margem:pct(fat-custo, fat), porUn:un ? Math.round((fat-custo)/un) : 0, fiado:D.soma(vs, v => D.total(v)-D.pago(v))};
  };
  const cv = canal('direta'), cr = canal('revenda');
  if (V.canal !== 'tudo' && (cv.fat || cr.fat)) {
    const c = V.canal === 'direta' ? cv : cr, nome = V.canal === 'direta' ? 'Vendas' : 'Revendas';
    if (!c.n) return topo + filtro + vazio('financeiro', `Sem ${nome.toLowerCase()} neste mês`, 'Escolha outro filtro ou mês.') + voltar;
    const porDia = dias.map(x => ({d:x.d, v:D.soma(c.vs.filter(v => v.data === x.d), D.total)})), max = Math.max(1, ...porDia.map(x => x.v));
    const formas = {}; D.S.pags.filter(p => !p.cancelado && c.vs.some(v => v.id === p.vendaId)).forEach(p => formas[p.forma] = (formas[p.forma] || 0) + p.valor);
    const itens = {}; c.vs.forEach(v => v.itens.forEach(i => { const p = itens[i.nome] ??= {q:0, l:0}; p.q += i.q; p.l += i.q*(i.preco-i.custo); }));
    const lista = Object.entries(itens).sort((x,y) => y[1].l - x[1].l);
    const mx = l => Math.max(1, ...l.map(x => x[1]));
    const g = (t, l) => card(t, l.map(([k,v]) => barra(k, v, mx(l))).join('') || '<p class="rotulo">Nada recebido ainda.</p>', 'largo');
    return topo + filtro +
    `<section class="card largo veredito ${c.lucro < 0 ? 'ruim' : 'bom'}"><div class="rotulo">${c.lucro < 0 ? 'Prejuízo' : 'Lucro'} com ${nome.toLowerCase()}</div><div class="gigante">${$$(c.lucro)}</div><p>${c.margem}% do que foi vendido neste canal.</p></section>
    <div class="grade largo">${bloco('Vendido', $$(c.fat), `${c.n} registros`)}${bloco('Custo dos produtos', $$(c.custo))}${bloco('Unidades', c.un)}${bloco('Ganho por unidade', $$(c.porUn))}${bloco('Valor médio', $$(Math.round(c.fat / c.n)))}${bloco('Fiado em aberto', $$(c.fiado))}</div>` +
    card('Dia a dia', `<div class="dias">${porDia.map(x => `<button data-a="dia" data-id="${x.d}" aria-label="${br(x.d)}: ${$$(x.v)}"><i style="height:${x.v ? Math.max(4, x.v/max*100) : 1}%"></i></button>`).join('')}</div><div class="eixo"><span>dia 1</span><span>dia ${n}</span></div>`, 'largo') +
    g('Como recebeu', Object.entries(formas)) +
    card('Lucro por produto', lista.map(([k,p]) => barra(`${esc(k)} <small>${p.q} un.</small>`, p.l, lista[0][1].l)).join(''), 'largo') +
    '<p class="rotulo largo">Despesas e perdas valem para o negócio todo e aparecem em "Tudo".</p>' + voltar;
  }
  const comparar = () => {
    const dif = cv.lucro - cr.lucro, linha = (t, a, b) => `<span>${t}</span><b>${a}</b><b>${b}</b>`;
    V.comparativo = `<p class="frase">${!dif ? 'Os dois deram o mesmo lucro.' : `Você ganha mais com <b>${dif > 0 ? 'Vendas' : 'Revendas'}</b>: ${$$(Math.abs(dif))} de lucro a mais neste mês.`}</p>
      <div class="compara"><span></span><em>Vendas</em><em>Revendas</em>${linha('Vendido', $$(cv.fat), $$(cr.fat))}${linha('Lucro', $$(cv.lucro), $$(cr.lucro))}${linha('Unidades', cv.un, cr.un)}${linha('Ganho por unidade', $$(cv.porUn), $$(cr.porUn))}${linha('Margem', cv.margem+'%', cr.margem+'%')}${linha('Fiado', $$(cv.fiado), $$(cr.fiado))}</div>
      <p class="rotulo">Lucro aqui é o vendido menos o custo dos produtos, antes de despesas e perdas.</p><h2>Lucro de cada um</h2>` + barra('Vendas', cv.lucro, Math.max(Math.abs(cv.lucro), Math.abs(cr.lucro))) + barra('Revendas', cr.lucro, Math.max(Math.abs(cv.lucro), Math.abs(cr.lucro)));
    return '<button class="link largo" data-a="ganho">Comparar vendas e revendas</button>';
  };
  if (!r.fat && !r.entradas && !r.saidas && !r.perdas) return topo + vazio('financeiro','Sem movimento neste mês','Use as setas para ver outro mês.') + voltar;

  const L = r.liquido, sobra = r.caixa;
  const veredito = L < 0 ? ['ruim', 'Você está perdendo dinheiro', `As vendas não cobriram custos, despesas e perdas. Faltaram ${$$(-L)}.`]
    : L === 0 ? ['', 'Ficou no zero a zero', 'O que as vendas renderam foi todo consumido por custos, despesas e perdas.']
    : ['bom', 'Você teve lucro', r.fat ? `De cada R$ 10,00 vendidos, sobraram cerca de ${$$(Math.round(L / r.fat * 1000))} de lucro.` : 'O resultado do mês foi positivo.'];
  const frases = [];
  frases.push(`Você vendeu <b>${$$(r.fat)}</b> em ${comVenda.length} dia${comVenda.length === 1 ? '' : 's'} com movimento${atual ? `, até o dia ${n}` : ''}.`);
  if (a.fat) frases.push(`Isso é <b>${Math.abs(pct(r.fat - a.fat, a.fat))}% ${r.fat >= a.fat ? 'a mais' : 'a menos'}</b> que ${atual ? 'nos mesmos dias do' : 'no'} mês anterior (${$$(a.fat)}).`);
  frases.push(sobra < 0
    ? `Saiu <b>${$$(-sobra)}</b> a mais do que entrou${compras ? `. As compras de mercadoria somaram ${$$(compras)}` : ''}.`
    : `Entrou <b>${$$(sobra)}</b> a mais do que saiu.`);
  if (L > 0 && sobra < 0) frases.push('Lucro e dinheiro em mãos são diferentes: mercadoria comprada e ainda não vendida, ou venda fiada, não aparecem como dinheiro.');
  if (r.pendente) frases.push(`Ainda falta receber <b>${$$(r.pendente)}</b> em fiado das vendas do mês. Esse valor ainda não é dinheiro seu em mãos.`);

  const maxDia = Math.max(1, ...dias.map(x => x.r.fat));
  let soma = 0; const acum = dias.map(x => soma += x.r.liquido);
  const alto = Math.max(0, ...acum), baixoA = Math.min(0, ...acum), faixa = alto - baixoA || 1;
  const px = i => acum.length > 1 ? i * 320 / (acum.length - 1) : 160, py = v => 6 + (alto - v) / faixa * 108;
  const melhor = comVenda.slice().sort((x,y) => y.r.fat - x.r.fat)[0], pior = comVenda.slice().sort((x,y) => x.r.fat - y.r.fat)[0];
  const semanas = []; for (let i = 0; i < n; i += 7) semanas.push([`Dias ${i+1} a ${Math.min(i+7,n)}`, D.soma(dias.slice(i,i+7), x => x.r.fat)]);
  const nomes = ['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'];
  const semana = nomes.map((nome, k) => { const l = dias.filter(x => new Date(x.d+'T12:00').getDay() === k); return [nome, l.length ? Math.round(D.soma(l, x => x.r.fat) / l.length) : 0]; });
  const prods = {}; r.vendas.forEach(v => v.itens.forEach(i => { const p = prods[i.nome] ??= {q:0, l:0, f:0}; p.q += i.q; p.f += i.q*i.preco; p.l += i.q*(i.preco-i.custo); }));
  const top = Object.entries(prods).sort((x,y) => y[1].l - x[1].l).slice(0,5);
  const parados = D.S.produtos.filter(p => p.ativo && p.qtd > 0 && !prods[D.nome(p)]);
  const grupo = (t, lista) => { const m = Math.max(1, ...lista.map(x => x[1])); return card(t, lista.map(([k,v]) => barra(k, v, m)).join('') || '<p class="rotulo">Sem dados.</p>', 'largo'); };

  return topo + filtro +
  `<section class="card largo veredito ${veredito[0]}"><div class="rotulo">${L < 0 ? 'Você perdeu' : 'Você ganhou'}</div><div class="gigante">${$$(Math.abs(L))}</div>
    <div class="partes"><span>Ganho já na mão</span><b class="${L - r.pendente < 0 ? 'ruim' : ''}">${$$(L - r.pendente)}</b><span>Falta receber (fiado)</span><b>${$$(r.pendente)}</b><span>Guardar para repor estoque</span><b>${$$(r.cmv)}</b></div>
    <details><summary class="link">Como cheguei nisso?</summary>
      <p class="frase">Vendeu ${$$(r.fat)}, menos ${$$(r.cmv)} de custo dos produtos, menos ${$$(r.despesas)} de despesas${r.perdas > 0 ? `, menos ${$$(r.perdas)} de perdas` : r.perdas < 0 ? `, mais ${$$(-r.perdas)} de sobras de estoque` : ''}: <b>${$$(L)}</b>.</p>
      <p class="frase">No caixa, entraram ${$$(r.entradas)} e saíram ${$$(r.saidas)}. Esse saldo é diferente do ganho, porque inclui compras de estoque e recebimentos de outros meses.</p></details></section>` +
  (cv.fat || cr.fat ? comparar() : '') +
  card('Como foi o mês', frases.map(f => `<p class="frase">${f}</p>`).join(''), 'largo') +
  card('Vendas dia a dia', `<div class="dias">${dias.map(x => `<button data-a="dia" data-id="${x.d}" aria-label="${br(x.d)}: ${$$(x.r.fat)}"><i style="height:${x.r.fat ? Math.max(4, x.r.fat/maxDia*100) : 1}%"></i></button>`).join('')}</div><div class="eixo"><span>dia 1</span><span>dia ${n}</span></div><p class="rotulo">Toque numa coluna para abrir o dia.</p>`, 'largo') +
  card('Lucro acumulado', `<div class="medio ${L < 0 ? 'ruim' : ''}">${$$(L)}</div><div class="plot"><svg viewBox="0 0 320 120" preserveAspectRatio="none" aria-hidden="true"><line x1="0" x2="320" y1="${py(0)}" y2="${py(0)}" class="zero"/><path class="traco" d="${acum.map((v,i) => (i ? 'L' : 'M') + px(i) + ',' + py(v)).join('')}"/></svg></div><p class="rotulo">A linha pontilhada é o zero. Abaixo dela é prejuízo.</p>`, 'largo') +
  `<h2 class="largo">Médias</h2><div class="grade largo">${bloco('Venda por dia', $$(Math.round(r.fat / n)), `em ${n} dia${n > 1 ? 's' : ''}`)}${bloco('Lucro por dia', $$(Math.round(L / n)))}${bloco('Valor por venda', $$(r.n ? Math.round(r.fat / r.n) : 0), `${r.n} vendas`)}${bloco('Margem de lucro', pct(L, r.fat) + '%')}${melhor ? bloco('Melhor dia', $$(melhor.r.fat), dm(melhor.d)) + bloco('Dia mais fraco', $$(pior.r.fat), dm(pior.d)) : ''}</div>` +
  grupo('Semana a semana', semanas) + grupo('Média por dia da semana', semana) +
  grupo('Como recebeu', Object.entries(r.formas)) +
  card('Produtos que mais deram lucro', top.map(([nome,p]) => `<div class="hbarra"><div><span>${esc(nome)}<small>${p.q} un. · vendeu ${$$(p.f)}</small></span><b>${$$(p.l)}</b></div><i style="width:${Math.max(3, p.l / Math.max(1, top[0][1].l) * 100)}%"></i></div>`).join('') || '<p class="rotulo">Sem vendas.</p>', 'largo') +
  (atual && parados.length ? card('Parados no mês', `<p class="rotulo">Têm estoque e não venderam: ${parados.map(p => esc(D.nome(p))).join(', ')}.</p>`, 'largo') : '') +
  (D.S.hist.length ? `<details class="largo"><summary>Correções registradas</summary>${D.S.hist.slice(-8).reverse().map(x => `<p class="frase">${br(x.data)}: ${esc(x.texto)}</p>`).join('')}</details>` : '') +
  `<div class="largo grade">${botao('fiados','Fiados a receber','','secundario')}${botao('csv','Copiar CSV','','secundario')}</div>` + voltar;
}};

// Retrospectiva do mês em stories. Usa só os dados reais do mês escolhido em V.mes.
const Stories = (() => {
  const NOMES = ['domingo','segunda','terça','quarta','quinta','sexta','sábado'];
  const MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
  const DUR = 6500;
  const mov = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let el, slides = [], i = 0, ultimoFoco;

  function dados() {
    const [ano, mes] = V.mes.split('-').map(Number), hoje = D.dia(), atual = V.mes === hoje.slice(0,7);
    const n = atual ? Number(hoje.slice(8)) : new Date(ano, mes, 0).getDate();
    const pad = k => `${V.mes}-${String(k).padStart(2,'0')}`;
    const r = D.resumo(pad(1), pad(31));
    const dias = Array.from({length:n}, (_, k) => ({d:pad(k+1), k, wd:new Date(pad(k+1)+'T12:00').getDay(), r:D.resumo(pad(k+1), pad(k+1))}));
    const ant = D.dia(new Date(ano, mes-2, 1)).slice(0,7), a = D.resumo(ant+'-01', `${ant}-${atual ? String(n).padStart(2,'0') : '31'}`);
    const canal = t => { const vs = r.vendas.filter(v => v.tipo === t && v.itens.length), fat = D.soma(vs, D.total), c = D.soma(vs, D.cmv); return {fat, lucro:fat-c, un:D.soma(vs, v => D.soma(v.itens, x => x.q)), n:vs.length}; };
    const sab = {}, base = {}, un = r.vendas.reduce((s, v) => s + D.soma(v.itens, x => x.q), 0);
    r.vendas.forEach(v => v.itens.forEach(x => {
      const [nome] = x.nome.split(' · '), s = sab[x.nome] ??= {q:0, l:0}, b = base[nome] ??= {q:0, l:0};
      s.q += x.q; s.l += x.q*(x.preco-x.custo); b.q += x.q; b.l += x.q*(x.preco-x.custo);
    }));
    const wd = Array.from({length:7}, (_, w) => { const l = dias.filter(x => x.wd === w); return {w, med:l.length ? D.soma(l, x => x.r.fat)/l.length : 0, tem:l.length}; });
    let seq = 0, melhorSeq = 0, fimSeq = 0;
    dias.forEach((x, k) => { seq = x.r.fat > 0 ? seq + 1 : 0; if (seq > melhorSeq) { melhorSeq = seq; fimSeq = k; } });
    const desp = {}; D.S.caixa.filter(c => c.tipo === 'saida' && !c.cancelado && c.cat !== 'Compra de mercadorias' && c.data.startsWith(V.mes)).forEach(c => desp[c.cat] = (desp[c.cat] || 0) + c.valor);
    const semanas = []; for (let k = 0; k < n; k += 7) semanas.push({t:`${k+1}–${Math.min(k+7, n)}`, v:D.soma(dias.slice(k, k+7), x => x.r.fat)});
    return {ano, mes, n, atual, r, dias, a, cv:canal('direta'), cr:canal('revenda'), sab:Object.entries(sab), base:Object.entries(base), un, wd, seq:melhorSeq, fimSeq,
      desp:Object.entries(desp).sort((x,y) => y[1]-x[1]), semanas, L:r.liquido, mao:r.liquido - r.pendente};
  }

  const num = (v, f = 'din') => `<span class="conta" data-v="${Math.round(v)}" data-f="${f}">${f === 'din' ? $$(0) : '0'}</span>`;
  const d = (k, extra = '') => `style="--d:${(k*.14).toFixed(2)}s${extra}"`;
  const pct = (v, t) => t ? Math.round(v / t * 100) : 0;
  const dm = x => br(x).slice(0,5);
  const dia = x => `${NOMES[x.wd][0].toUpperCase()}${NOMES[x.wd].slice(1)}, ${Number(x.d.slice(8))}`;

  function montar() {
    const s = dados(), {r} = s, L = [], plural = (q, u, p) => `${q} ${q === 1 ? u : p}`;
    const nomeMes = MESES[s.mes-1];
    if (!r.fat && !r.entradas && !r.saidas && !r.perdas) return [{tema:'cafe', html:`<p class="k" ${d(0)}>${nomeMes} ${s.ano}</p><h2 class="g" ${d(1)}>Sem movimento neste mês</h2><p class="sub" ${d(2)}>Registre vendas e volte aqui para ver a sua retrospectiva.</p>`, fim:true}];

    L.push({tema:'cafe', html:`<p class="k" ${d(0)}>ENJOY·DUBAI</p><p class="sub" ${d(1)}>Sua retrospectiva de</p><h2 class="enorme" ${d(2)}>${nomeMes}</h2><p class="sub" ${d(4)}>${s.ano}${s.atual ? ` · até o dia ${s.n}` : ''}</p><p class="dica" ${d(6)}>Toque para avançar · segure para pausar</p>`});

    const mais = s.a.fat ? (r.fat >= s.a.fat ? 'a mais' : 'a menos') : '';
    L.push({tema:'rose', html:`<p class="k" ${d(0)}>Você vendeu</p><div class="enorme" ${d(1)}>${num(r.fat)}</div><p class="sub" ${d(3)}>em ${plural(r.n, 'venda', 'vendas')} e ${plural(s.un, 'unidade', 'unidades')}</p>${s.a.fat ? `<p class="selo ${r.fat >= s.a.fat ? 'bom' : 'ruim'}" ${d(5)}>${r.fat >= s.a.fat ? '↗' : '↘'} ${Math.abs(pct(r.fat - s.a.fat, s.a.fat))}% ${mais} que ${s.atual ? 'nos mesmos dias do' : 'no'} mês anterior</p>` : ''}`});

    const com = s.dias.filter(x => x.r.fat > 0);
    const rende = com.slice().sort((x,y) => y.r.fat - x.r.fat)[0], lucro = s.dias.slice().sort((x,y) => y.r.liquido - x.r.liquido)[0];
    if (rende) L.push({tema:'noite', html:`<p class="k" ${d(0)}>O dia que mais vendeu</p><h2 class="g" ${d(1)}>${dia(rende)}</h2><div class="enorme" ${d(2)}>${num(rende.r.fat)}</div><p class="sub" ${d(4)}>${plural(rende.r.n, 'venda', 'vendas')} · ${(rende.r.fat / Math.max(1, r.fat) * 100).toFixed(0)}% do mês inteiro</p>`});
    if (lucro && lucro.r.liquido > 0 && (!rende || lucro.d !== rende.d)) L.push({tema:'verde', html:`<p class="k" ${d(0)}>O dia que mais deixou lucro</p><h2 class="g" ${d(1)}>${dia(lucro)}</h2><div class="enorme" ${d(2)}>${num(lucro.r.liquido)}</div><p class="sub" ${d(4)}>de lucro, já descontados custos e despesas do dia</p>`});

    const w = s.wd.filter(x => x.tem > 1 || s.n < 14).sort((x,y) => y.med - x.med)[0];
    if (w && w.med > 0) L.push({tema:'creme', html:`<p class="k" ${d(0)}>Seu melhor dia da semana</p><h2 class="enorme" ${d(1)}>${NOMES[w.w][0].toUpperCase()+NOMES[w.w].slice(1)}</h2><p class="sub" ${d(3)}>rende em média ${num(w.med)} por dia</p><div class="semana" ${d(4)}>${s.wd.map(x => `<span class="${x.w === w.w ? 'on' : ''}"><i style="height:${Math.max(4, x.med / w.med * 100)}%;--d:${(1 + x.w*.1).toFixed(2)}s"></i><small>${NOMES[x.w].slice(0,3)}</small></span>`).join('')}</div>`});

    const maxv = Math.max(1, ...s.dias.map(x => x.r.fat)), off = new Date(`${V.mes}-01T12:00`).getDay();
    L.push({tema:'cafe', html:`<p class="k" ${d(0)}>Seu mês em cores</p><h2 class="g" ${d(1)}>${com.length} de ${s.n} dias com venda</h2><div class="mapa">${['D','S','T','Q','Q','S','S'].map(x => `<small>${x}</small>`).join('')}${'<span></span>'.repeat(off)}${s.dias.map(x => `<b style="--a:${x.r.fat ? (.22 + .78 * x.r.fat / maxv).toFixed(2) : 0};--d:${(1 + x.k*.035).toFixed(2)}s" class="${rende && x.d === rende.d ? 'top' : ''}">${x.k+1}</b>`).join('')}</div><p class="sub" ${d(5)}>Quanto mais forte a cor, mais você vendeu.</p>`});

    const { cv, cr } = s, tot = Math.max(1, cv.lucro, cr.lucro, 1);
    if (cv.fat || cr.fat) {
      const venceu = cv.lucro >= cr.lucro ? 'Vendas' : 'Revendas', unico = !(cv.fat && cr.fat);
      L.push({tema:'rose', html:`<p class="k" ${d(0)}>Onde você ganhou mais</p><h2 class="g" ${d(1)}>${unico ? `Tudo veio de ${venceu}` : `${venceu} deram mais lucro`}</h2>
        <div class="duelo"><div ${d(2)}><span>Vendas</span><b>${num(cv.lucro)}</b><i style="--w:${Math.max(0, cv.lucro) / tot * 100}%"></i><small>${plural(cv.un, 'unidade', 'unidades')} · ${pct(cv.lucro, cv.fat)}% de margem</small></div>
        <div ${d(3)}><span>Revendas</span><b>${num(cr.lucro)}</b><i style="--w:${Math.max(0, cr.lucro) / tot * 100}%"></i><small>${plural(cr.un, 'unidade', 'unidades')} · ${pct(cr.lucro, cr.fat)}% de margem</small></div></div>
        ${!unico && cv.un && cr.un ? `<p class="sub" ${d(5)}>Cada unidade deixa ${$$(Math.round(cv.lucro / cv.un))} em venda e ${$$(Math.round(cr.lucro / cr.un))} em revenda.</p>` : ''}`});
    }

    const top = s.base.sort((x,y) => y[1].l - x[1].l).slice(0,3);
    if (top.length && top[0][1].l > 0) L.push({tema:'noite', html:`<p class="k" ${d(0)}>Seu produto campeão</p><h2 class="enorme medio" ${d(1)}>${esc(top[0][0])}</h2><p class="sub" ${d(2)}>deixou ${num(top[0][1].l)} de lucro com ${plural(top[0][1].q, 'unidade', 'unidades')}</p>
      <ol class="rank">${top.map(([n, p], k) => `<li ${d(3 + k)}><span>${k+1}</span><div><b>${esc(n)}</b><i style="--w:${Math.max(4, p.l / top[0][1].l * 100)}%"></i></div><em>${$$(p.l)}</em></li>`).join('')}</ol>`});

    const sabor = s.sab.sort((x,y) => y[1].q - x[1].q)[0];
    if (sabor) { const [nome, ...sb] = sabor[0].split(' · '); L.push({tema:'creme', html:`<p class="k" ${d(0)}>O mais pedido</p><h2 class="g" ${d(1)}>${esc(nome)}</h2>${sb.length ? `<p class="sabor" ${d(2)}>${esc(sb.join(' · '))}</p>` : ''}<div class="enorme" ${d(3)}>${num(sabor[1].q, 'int')}<small> un.</small></div><p class="sub" ${d(5)}>${pct(sabor[1].q, s.un)}% de tudo o que saiu do estoque</p>`}); }

    const fm = Object.entries(r.formas).sort((x,y) => y[1]-x[1]), tf = D.soma(fm, x => x[1]);
    if (fm.length) L.push({tema:'rose', html:`<p class="k" ${d(0)}>Como seus clientes pagam</p><h2 class="enorme medio" ${d(1)}>${pct(fm[0][1], tf)}% ${fm[0][0] === 'PIX' ? 'no PIX' : fm[0][0] === 'Dinheiro' ? 'em dinheiro' : fm[0][0] === 'Débito' ? 'no débito' : 'no crédito'}</h2><div class="formas">${fm.map(([n, v], k) => `<div ${d(2 + k)}><span>${n}</span><i style="--w:${v / fm[0][1] * 100}%"></i><b>${$$(v)}</b></div>`).join('')}</div>`});

    if (s.semanas.length > 1) { const mx = Math.max(1, ...s.semanas.map(x => x.v)), mel = s.semanas.reduce((p, x) => x.v > p.v ? x : p); L.push({tema:'noite', html:`<p class="k" ${d(0)}>O ritmo do mês</p><h2 class="g" ${d(1)}>Melhor semana: dias ${mel.t}</h2><div class="colunas2">${s.semanas.map((x, k) => `<span class="${x === mel ? 'on' : ''}"><b>${$$(x.v).replace(',00','')}</b><i style="height:${Math.max(4, x.v / mx * 100)}%;--d:${(1 + k*.14).toFixed(2)}s"></i><small>${x.t}</small></span>`).join('')}</div>`}); }

    if (s.seq >= 3) L.push({tema:'verde', html:`<p class="k" ${d(0)}>Sua maior sequência</p><div class="enorme" ${d(1)}>${num(s.seq, 'int')}</div><h2 class="g" ${d(3)}>dias seguidos vendendo</h2><p class="sub" ${d(4)}>de ${dm(s.dias[s.fimSeq - s.seq + 1].d)} a ${dm(s.dias[s.fimSeq].d)}</p>`});

    // onde apertou: dias no vermelho, maior despesa e perdas
    const verm = s.dias.filter(x => x.r.liquido < 0), pior = verm.slice().sort((x,y) => x.r.liquido - y.r.liquido)[0];
    const perdeu = Object.entries(Object.fromEntries(s.base)).filter(([,p]) => p.l < 0);
    if (verm.length || r.perdas > 0 || perdeu.length || s.desp.length) L.push({tema:'vermelho', html:`<p class="k" ${d(0)}>Onde apertou</p><h2 class="g" ${d(1)}>${verm.length ? `${plural(verm.length, 'dia fechou', 'dias fecharam')} no vermelho` : 'Nenhum dia fechou no vermelho'}</h2>
      <ul class="apertou">${pior ? `<li ${d(2)}><span>Pior dia · ${dm(pior.d)}</span><b>${$$(pior.r.liquido)}</b></li>` : ''}${s.desp[0] ? `<li ${d(3)}><span>Maior despesa · ${esc(s.desp[0][0])}</span><b>${$$(s.desp[0][1])}</b></li>` : ''}<li ${d(4)}><span>Despesas no mês</span><b>${$$(r.despesas)}</b></li>${r.perdas > 0 ? `<li ${d(5)}><span>Perdas de estoque</span><b>${$$(r.perdas)}</b></li>` : ''}${perdeu.map(([n, p], k) => `<li ${d(6 + k)}><span>Vendido abaixo do custo · ${esc(n)}</span><b>${$$(p.l)}</b></li>`).join('')}</ul>`});

    L.push({tema:'creme', html:`<p class="k" ${d(0)}>Na prática</p><h2 class="g" ${d(1)}>Para onde foi o dinheiro</h2>
      <div class="partes2"><div ${d(2)}><span>Ganho já na sua mão</span><b class="${s.mao < 0 ? 'ruim' : ''}">${num(s.mao)}</b></div><div ${d(3)}><span>Falta receber (fiado)</span><b>${num(r.pendente)}</b></div><div ${d(4)}><span>Guardar para repor estoque</span><b>${num(r.cmv)}</b></div></div>
      <p class="sub" ${d(6)}>Seu caixa ${r.caixa < 0 ? 'ficou' : 'cresceu'} ${num(Math.abs(r.caixa))} ${r.caixa < 0 ? 'abaixo' : 'neste mês'}.</p>`});

    const m = pct(s.L, r.fat);
    L.push({tema:s.L < 0 ? 'vermelho' : 'verde', fim:true, html:`<span class="chuva" aria-hidden="true">${Array.from({length:14}, (_, k) => `<i style="--x:${(k*7.3+4)%96}%;--t:${3 + k%4}s;--e:${(k*.37).toFixed(2)}s"></i>`).join('')}</span><p class="k" ${d(0)}>${nomeMes} em resumo</p><p class="sub" ${d(1)}>${s.L < 0 ? 'Você perdeu' : 'Você ganhou'}</p><div class="enorme" ${d(2)}>${num(Math.abs(s.L))}</div><p class="sub" ${d(4)}>${r.fat ? `${Math.abs(m)}% de margem · de cada R$ 10 vendidos, ${s.L < 0 ? 'faltaram' : 'sobraram'} ${$$(Math.abs(Math.round(s.L / r.fat * 1000)))}` : ''}</p>
      <div class="acoesfim" ${d(6)}><button type="button" data-st="reiniciar">Rever</button><button type="button" data-st="fechar" class="pri">Fechar</button></div>`});
    return L;
  }

  // Valores grandes nunca quebram de linha: encolhe a fonte até caber, medindo com o número final.
  function ajustar(raiz) {
    const larg = raiz.querySelector('.cena').clientWidth;
    raiz.querySelectorAll('.enorme').forEach(e => {
      const cs = e.querySelectorAll('.conta'); if (!cs.length) return;
      e.classList.add('nw');
      const guarda = [...cs].map(x => x.textContent);
      cs.forEach(x => x.textContent = x.dataset.f === 'din' ? $$(Number(x.dataset.v)) : x.dataset.v);
      let fs = parseFloat(getComputedStyle(e).fontSize);
      while (e.scrollWidth > larg && fs > 22) { fs -= 2; e.style.fontSize = fs + 'px'; }
      cs.forEach((x, k) => x.textContent = guarda[k]);
    });
  }
  function contar(raiz) {
    raiz.querySelectorAll('.conta').forEach(e => {
      const alvo = Number(e.dataset.v), fmt = v => e.dataset.f === 'din' ? $$(v) : String(Math.round(v));
      if (mov || !alvo) return void (e.textContent = fmt(alvo));
      const t0 = performance.now() + 250;
      const passo = t => { const p = Math.min(1, Math.max(0, (t - t0) / 1300)); e.textContent = fmt(alvo * (1 - Math.pow(1 - p, 3))); if (p < 1 && e.isConnected) requestAnimationFrame(passo); };
      requestAnimationFrame(passo);
    });
  }

  function mostrar() {
    const s = slides[i];
    el.dataset.tema = s.tema;
    el.querySelector('.barras').innerHTML = slides.map((_, k) => `<i class="${k < i ? 'feito' : k === i ? 'ativo' : ''}" ${k === i && !s.fim ? `style="--dur:${DUR}ms"` : ''}></i>`).join('');
    const c = el.querySelector('.palco');
    c.innerHTML = `<div class="cena">${s.html}</div>`; ajustar(c); contar(c);
    el.classList.toggle('ultimo', !!s.fim);
  }
  const ir = k => { const j = i + k; if (j < 0) { i = 0; mostrar(); } else if (j < slides.length) { i = j; mostrar(); } };

  function abrir() {
    if (el) return;
    slides = montar(); i = 0; ultimoFoco = document.activeElement;
    const ano = V.mes.split('-')[0], mes = MESES[Number(V.mes.split('-')[1]) - 1];
    el = document.createElement('div'); el.id = 'stories'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', `Retrospectiva de ${mes} de ${ano}`); el.tabIndex = -1;
    if (mov) el.classList.add('semauto');
    el.innerHTML = `<div class="fundo2"><i></i><i></i><i></i></div><div class="barras" aria-hidden="true"></div><button type="button" class="x" data-st="fechar" aria-label="Fechar retrospectiva">✕</button><div class="palco" aria-live="polite"></div>`;
    document.body.appendChild(el); document.documentElement.classList.add('travado');
    mostrar(); el.focus();
    let t0 = 0, seg = false, tm;
    const palco = el;
    palco.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; t0 = Date.now(); seg = false; tm = setTimeout(() => { seg = true; el.classList.add('pausa'); }, 220); });
    palco.addEventListener('pointerup', e => { clearTimeout(tm); el.classList.remove('pausa'); if (!t0) return; t0 = 0; if (!seg) ir(e.clientX < innerWidth * .33 ? -1 : 1); });
    palco.addEventListener('pointercancel', () => { clearTimeout(tm); t0 = 0; el.classList.remove('pausa'); });
    palco.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('animationend', e => { if (e.target.matches('.barras .ativo')) ir(1); });
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-st]'); if (!b) return;
      if (b.dataset.st === 'fechar') fechar(); else { i = 0; mostrar(); }
    });
    document.addEventListener('keydown', teclas);
  }
  function teclas(e) {
    if (e.key === 'Escape') fechar();
    else if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); ir(1); }
    else if (e.key === 'ArrowLeft') ir(-1);
  }
  function fechar() {
    if (!el) return;
    document.removeEventListener('keydown', teclas); el.remove(); el = null;
    document.documentElement.classList.remove('travado'); try { ultimoFoco?.focus(); } catch {}
  }
  return {abrir, fechar, montar, get aberto() { return !!el; }, get indice() { return i; }};
})();

const raiz = document.documentElement, temaInicial = raiz.getAttribute('data-theme');
let tema = 'auto';
try { tema = localStorage.getItem('enjoy-tema') || 'auto'; } catch {}
function temaAtual() { return tema; }
function aplicarTema(v) {
  tema = v; const t = v === 'auto' ? temaInicial : v;
  t ? raiz.setAttribute('data-theme', t) : raiz.removeAttribute('data-theme');
  try { localStorage.setItem('enjoy-tema', v); } catch {}
}
if (tema !== 'auto') aplicarTema(tema);
const tela = document.getElementById('tela'), barra = document.getElementById('barra'), dlg = document.getElementById('dlg');
const rota = () => TELAS[location.hash.slice(1)] ? location.hash.slice(1) : 'inicio';
function desenhar(topo) {
  const r = rota(), y = scrollY;
  // carrinho nunca guarda produto desativado ou mais do que há em estoque
  for (const i in V.cart) { const p = D.prod(i); if (!p || !p.ativo) delete V.cart[i]; else V.cart[i] = Math.min(V.cart[i], p.qtd); }
  const sf = document.getElementById('selo-falha'), av = Nuvem.aviso();
  sf.hidden = !D.falha && !av; if (av) sf.textContent = av; else sf.textContent = 'Não estou conseguindo salvar neste navegador. Copie o backup em Ajustes.';
  if (V.dataVenda && V.dataVenda >= D.dia()) V.dataVenda = '';
  document.documentElement.classList.toggle('revenda', r === 'vender' && V.tipo === 'revenda');
  const sd = document.getElementById('selo-dia'); sd.hidden = !V.dataVenda;
  if (V.dataVenda) sd.innerHTML = `<span>Você está no dia <b>${br(V.dataVenda).slice(0,5)}</b></span><button type="button" data-a="hoje">Voltar para hoje</button>`;
  document.getElementById('titulo').textContent = TELAS[r].titulo || TELAS[r].nome;
  tela.innerHTML = TELAS[r].html();
  if (topo === true) { tela.classList.remove('entrando'); void tela.offsetWidth; tela.classList.add('entrando'); V.ponto = V.barraDia = -1; }
  barra.innerHTML = Object.entries(TELAS).filter(([,t]) => !t.oculto).map(([k,t]) => `<a href="#${k}" ${k===(r==='relatorio'?'financeiro':r)?'aria-current="page"':''}>${UI.icone(k)}<span>${t.nome}</span></a>`).join('');
  scrollTo(0, topo === true ? 0 : y);
}
let timer;
function avisar(msg) {
  const a = document.getElementById('aviso');
  a.textContent = msg; a.classList.add('on');
  clearTimeout(timer); timer = setTimeout(() => a.classList.remove('on'), msg.length > 40 ? 6000 : 3000);
}
// Janela com formulário. campos: [nome, rótulo, tipo, valor, opções]
function abrir(titulo, campos, ok, acao, extra = '') {
  dlg.innerHTML = `<form><h2>${titulo}</h2>${extra}${campos.map(([n,r,t='text',v='',o]) => `<label>${r}${
    t === 'select' ? `<select class="busca" name="${n}">${o.map(x=>`<option ${x===v?'selected':''}>${esc(x)}</option>`).join('')}</select>` :
    t === 'area' ? `<textarea class="busca" name="${n}" rows="5">${esc(v)}</textarea>` :
    `<input class="busca" name="${n}" type="${t==='money'?'number':t}" ${t==='money'?'step="0.01" min="0" inputmode="decimal"':t==='number'?'step="1" min="0" inputmode="numeric"':''} ${t==='file'?'accept="image/*"':`value="${esc(v)}"`}>`}</label>`).join('')}
    <p class="ruim" id="erro" role="alert"></p>${ok ? `<button class="primario" type="submit">${ok}</button>` : ''}<button class="secundario" type="button" data-fechar>Voltar</button></form>`;
  const form = dlg.querySelector('form'); let ocupado = false;
  form.onsubmit = async e => {
    e.preventDefault(); if (ocupado) return; ocupado = true;
    try { const msg = await acao(Object.fromEntries(new FormData(form))); dlg.close(); desenhar(); avisar(D.falha ? 'ATENÇÃO: não consegui salvar neste navegador. Copie o backup em Ajustes.' : typeof msg === 'string' ? msg : 'Pronto.'); }
    catch (x) { form.querySelector('#erro').textContent = x.message; ocupado = false; }
  };
  if (!dlg.open) dlg.showModal();
}
const cent = v => Math.round(Number(v || 0) * 100);
const reais = c => (c / 100).toFixed(2);
const foto = arq => new Promise((ok, no) => {
  const img = new Image(), url = URL.createObjectURL(arq);
  img.onload = () => { const e = Math.min(1, 240 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = img.width*e; c.height = img.height*e; c.getContext('2d').drawImage(img,0,0,c.width,c.height); URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', .7)); };
  img.onerror = () => no(new Error('Não consegui ler a foto.')); img.src = url;
});
function formGrupo(k) {
  const p = D.S.produtos.find(x => (x.grupo || x.id) === k) || {};
  abrir(k ? 'Editar produto' : 'Novo produto', [['nome','Nome','text',p.nome],['categoria','Linha','text',p.categoria],
    ['sabores', k ? 'Adicionar sabores (separe por vírgula)' : 'Sabores (separe por vírgula)'],
    ['custo','Custo (R$)','money',k?reais(p.custo):''],['venda','Preço de venda (R$)','money',k?reais(p.venda):''],['revenda','Preço de revenda (R$)','money',k?reais(p.revenda):''],['foto','Foto (opcional)','file']], 'Salvar',
    async f => {
      const base = {nome:f.nome.trim(), categoria:f.categoria.trim(), venda:cent(f.venda), revenda:cent(f.revenda)};
      // custo só é regravado se for alterado, para não apagar o custo médio de cada sabor
      if (!k || cent(f.custo) !== p.custo) base.custo = cent(f.custo);
      if (f.foto?.size) base.foto = await foto(f.foto);
      D.salvarGrupo(k, base, f.sabores.split(',').map(s => s.trim()).filter(Boolean));
    });
}
const pagsDaVenda = v => { const l = D.S.pags.filter(g => g.vendaId === v.id && !g.cancelado); return l.length ? `<p class="rotulo">Pagamentos recebidos</p>` + l.map(g => `<div class="linha"><span>${br(g.data)} · ${esc(g.forma)}</span><span>${$$(g.valor)} <button type="button" class="desfaz" data-a="desfazerPag" data-id="${g.id}">Desfazer</button></span></div>`).join('') : ''; };
const MOV = {'Entrada (compra)':'entrada','Saída manual':'saída','Perda':'perda'};
const ACOES = {
  novoProduto: () => formGrupo(),
  aTodos: () => { V.aTodos = !V.aTodos; ACOES.atividade(); },
  aba: k => { V.aba = k; ACOES.atividade(); },
  atividade: () => {
    const L = [];
    D.S.caixa.filter(c => !c.cancelado && c.cat !== 'Compra de mercadorias').forEach(c => L.push({id:c.id, data:c.data, tipo:c.tipo === 'saida' ? 'despesa' : 'receita', nome:(c.tipo === 'saida' ? 'Despesa' : 'Receita') + ' · ' + esc(c.cat) + (c.desc ? ' · ' + esc(c.desc) : ''), valor:(c.tipo === 'saida' ? '− ' : '+ ') + $$(c.valor), a:'desfazer', k:'caixa:' + c.id}));
    D.S.movs.filter(m => !m.desfeito && ['entrada','perda','saída','ajuste','correção'].includes(m.tipo)).forEach(m => L.push({id:m.id, data:m.data, tipo:'estoque', nome:({entrada:'Entrada no estoque','correção':'Contagem corrigida',perda:'Perda','saída':'Saída manual',ajuste:'Ajuste'})[m.tipo] + ' · ' + esc(m.nome), valor:(m.q > 0 ? '+' : '') + m.q + ' un.', a:'desfazer', k:'mov:' + m.id}));
    D.S.vendas.filter(v => !v.cancelada && !v.acerto).forEach(v => L.push({id:v.id, data:v.data, tipo:v.tipo === 'revenda' ? 'revenda' : 'venda', nome:(v.tipo === 'revenda' ? 'Revenda' : 'Venda') + ' · ' + esc(v.itens.map(x => x.q + '× ' + x.nome).join(', ')) + (v.cliente ? ' · ' + esc(v.cliente) : ''), valor:$$(D.total(v)), a:'estornar', k:v.id}));
    const dia_ = V.dataVenda && !V.aTodos ? V.dataVenda : '';
    if (dia_) for (let i = L.length - 1; i >= 0; i--) if (L[i].data !== dia_) L.splice(i, 1);
    L.sort((x, y) => x.id < y.id ? 1 : x.id > y.id ? -1 : 0);
    const ABAS = [['todas','Todas'],['venda','Vendas'],['revenda','Revendas'],['despesa','Despesas'],['receita','Receitas'],['estoque','Estoque']];
    const aba = ABAS.some(x => x[0] === V.aba) ? V.aba : 'todas', lista = aba === 'todas' ? L : L.filter(x => x.tipo === aba);
    const abas = `<div class="chips mini">${ABAS.map(([k, n]) => `<button type="button" data-a="aba" data-id="${k}" aria-pressed="${k === aba}">${n}${k === 'todas' ? '' : ' ' + L.filter(x => x.tipo === k).length}</button>`).join('')}</div>`;
    abrir(dia_ ? 'Lançamentos de ' + br(dia_).slice(0, 5) : 'Últimos lançamentos', [], '', null, (V.dataVenda ? `<p class="rotulo">${dia_ ? 'Mostrando só este dia.' : 'Mostrando todos os dias.'} <button type="button" class="desfaz" data-a="aTodos">${dia_ ? 'Ver todos os dias' : 'Ver só ' + br(V.dataVenda).slice(0, 5)}</button></p>` : '') + abas + '<p class="rotulo">O mais recente fica em cima. Desfazer tira do cálculo, mas continua no histórico.</p>' + (lista.slice(0, 40).map(x => `<div class="linha"><span>${x.nome}<br><small class="rotulo">${br(x.data)}</small></span><span>${x.valor}<br><button type="button" class="desfaz" data-a="${x.a}" data-id="${x.k}">${x.a === 'estornar' ? 'Estornar' : 'Desfazer'}</button></span></div>`).join('') || '<p class="rotulo">Nada nesta aba.</p>') + (lista.length > 40 ? `<p class="rotulo">Mostrando os 40 mais recentes de ${lista.length}.</p>` : ''));
  },
  desfazer: k => { const [t, i] = k.split(':'); abrir('Desfazer lançamento', [['motivo','Motivo (opcional)']], 'Desfazer', f => D.desfazer(t, i, f.motivo.trim()), '<p class="rotulo">Sai das contas e dos relatórios, mas fica registrado no histórico.</p>'); },
  desfazerPag: i => abrir('Desfazer pagamento', [['motivo','Motivo (opcional)']], 'Desfazer', f => D.desfazer('pag', i, f.motivo.trim()), '<p class="rotulo">A venda volta a ficar com esse valor pendente.</p>'),
  sincronizar: () => { avisar('Sincronizando…'); Nuvem.sincronizar().then(() => desenhar()); },
  sair: () => { let forca = false; abrir('Sair da conta', [], 'Sair', async () => { try { await Nuvem.sair(forca); } catch (e) { forca = true; throw e; } }, '<p>Os dados continuam salvos na nuvem. Ao entrar de novo eles voltam.</p>'); },
  copiaLocal: () => { const c = Nuvem.copia(); c ? copiar('Dados antigos deste aparelho', JSON.stringify(JSON.parse(c).dados)) : avisar('Nada guardado.'); },
  instalar: () => { if (window.pwaPrompt) { const p = window.pwaPrompt; window.pwaPrompt = null; p.prompt(); } else abrir('Instalar no celular', [], '', null, '<p>No Chrome do Android, toque nos <b>três pontinhos ⋮</b> no canto de cima e escolha <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.</p><p class="rotulo">Se não aparecer, abra o endereço do app no Chrome (não dentro de outro aplicativo).</p>'); },
  conferir: () => { const pr = D.auditar(); abrir('Conferir estoque', [], '', null, pr.length ? `<p class="ruim">Encontrei ${pr.length} diferença(s):</p>` + pr.map(x => `<p class="frase">${esc(x)}</p>`).join('') : `<p class="bom">Tudo certo. ${D.S.produtos.length} sabores conferidos: estoque, histórico e vendas batem.</p>`); },
  historico: i => {
    const p = D.prod(i), T = {desfazer:'Desfeito', entrada:'Entrada de compra', venda:'Venda', estorno:'Estorno de venda', 'correção':'Contagem corrigida', perda:'Perda', 'saída':'Saída manual', ajuste:'Ajuste', 'consignação':'Consignação', 'devolução':'Devolução'};
    let saldo = 0; const l = D.S.movs.filter(m => m.pid === i).map(m => ({...m, saldo: saldo += m.q}));
    abrir(esc(D.nome(p)) + ' · histórico', [], '', null, `<p class="rotulo">Hoje: ${p.qtd} un.${l.length > 40 ? ' · mostrando os 40 últimos' : ''}</p>` + (linhas(l.slice(-40).reverse().map(m => [`${T[m.tipo] || m.tipo}<br><small class="rotulo">${br(m.data)}${m.motivo ? ' · ' + esc(m.motivo) : ''}</small>`, `${m.q > 0 ? '+' : ''}${m.q} → <b>${m.saldo}</b>`])) || '<p class="rotulo">Sem movimentos.</p>'));
  },
  estoqueTotal: () => {
    const ps = D.S.produtos.filter(p => p.ativo), total = D.soma(ps, p => p.qtd);
    abrir('Estoque completo', [], '', null, `<p class="medio">${total} <small class="rotulo">unidades</small></p><p class="rotulo">Valor investido: ${$$(investido())}</p>` +
      (grupos(ps).map(([, l]) => `<h2>${esc(l[0].nome)} <small class="rotulo">${D.soma(l, p => p.qtd)} un.</small></h2>` + linhas(l.map(p => [selo(p) + esc(p.sabor || 'Único'), p.qtd]))).join('') || '<p class="rotulo">Nenhum produto cadastrado.</p>') +
      `<button type="button" class="secundario" data-fechar data-ir="estoque">Ir para o Estoque</button>`);
  },
  stories: () => Stories.abrir(),
  ganho: () => abrir('Onde você ganha mais', [], '', null, V.comparativo),
  olho: () => { V.oculto = !V.oculto; document.body.classList.toggle('oculto', V.oculto); },
  ponto: i => { V.ponto = Number(i); desenhar(); },
  coluna: i => { V.barraDia = Number(i); desenhar(); },
  expandir: k => { V.expandido = V.expandido === k ? '' : k; desenhar(); },
  fiados: () => abrir('Fiados a receber', [], '', null, aReceber().map(v => `<button type="button" class="item" data-a="venda" data-id="${v.id}"><span>${esc(v.cliente) || 'Sem nome'}<br><small class="rotulo">${br(v.data)} · ${v.itens.map(i=>`${i.q} × ${esc(i.nome)}`).join(', ')}</small></span><span>${$$(D.total(v)-D.pago(v))}<br><small class="bom">Receber ›</small></span></button>`).join('') || '<p class="rotulo">Nenhum fiado pendente.</p>'),
  editarGrupo: k => formGrupo(k),
  por: i => { D.corrigir(i, D.prod(i).qtd + 1); desenhar(); },
  tirar: i => { const p = D.prod(i); if (p.qtd) { D.corrigir(i, p.qtd - 1); desenhar(); } },
  digitar: i => abrir(esc(D.nome(D.prod(i))), [['q','Quantidade em estoque','number',D.prod(i).qtd]], 'Salvar', f => { if (f.q === '') throw new Error('Informe a quantidade.'); D.corrigir(i, Number(f.q)); }),
  produto: i => { const p = D.prod(i); abrir(esc(D.nome(p)), [['tipo','Movimentar','select','Entrada (compra)',Object.keys(MOV)],['q','Quantidade','number'],['custo','Custo unitário da entrada (R$)','money',reais(p.custo)],['pagou','Compra paga agora?','select','Sim',['Sim','Não']],['motivo','Motivo (saída ou perda)']], 'Registrar',
    f => D.noDia(V.dataVenda, () => D.estoque(i, MOV[f.tipo], Number(f.q), cent(f.custo), f.pagou === 'Sim', f.motivo.trim())),
    `<p class="rotulo">Estoque atual: ${p.qtd}</p><button type="button" class="secundario" data-a="sabor" data-id="${i}">Renomear ou desativar sabor</button><button type="button" class="secundario" data-a="historico" data-id="${i}">Ver histórico deste sabor</button>`); },
  sabor: i => { const p = D.prod(i); abrir('Sabor', [['sabor','Nome do sabor','text',p.sabor||''],['status','Status','select',p.ativo?'Ativo':'Inativo',['Ativo','Inativo']]], 'Salvar', f => { p.sabor = f.sabor.trim(); p.ativo = f.status === 'Ativo'; D.salvar(); }); },
  niveis: () => abrir('Limites de estoque', [['baixo','Baixo: até','number',D.S.niveis.baixo],['critico','Quase zerando: até','number',D.S.niveis.critico]], 'Salvar', f => {
    const baixo = Number(f.baixo), critico = Number(f.critico);
    if (!(critico >= 1 && baixo > critico)) throw new Error('O limite baixo deve ser maior que o de quase zerando, e este pelo menos 1.');
    D.S.niveis = {baixo, critico}; D.salvar();
  }),
  mais: i => { V.cart[i] = Math.min(D.prod(i).qtd, (V.cart[i]||0) + 1); desenhar(); },
  menos: i => { V.cart[i] = Math.max(0, (V.cart[i]||0) - 1); desenhar(); },
  finalizar: () => {
    const [t] = totaisCarrinho(); if (!t) return avisar('Adicione produtos com preço.');
    if (V.fiado && !V.cliente.trim()) return avisar('Escreva o nome de quem ficou devendo.');
    abrir('Confirmar venda', [], 'Confirmar', () => {
      D.vender({itens:Object.entries(V.cart).filter(([,q])=>q).map(([pid,q])=>({pid,q})), tipo:V.tipo, cliente:V.cliente.trim(), forma:V.forma, paga:!V.fiado, data:V.dataVenda});
      Object.assign(V, {cart:{}, cliente:'', fiado:false});
    }, `<p>${$$(t)} · ${V.fiado ? 'pendente' : V.forma}</p>${V.dataVenda && V.dataVenda !== D.dia() ? `<p class="ruim">Será registrada em ${br(V.dataVenda)}, não hoje.</p>` : ''}`);
  },
  venda: i => {
    const v = D.S.vendas.find(x => x.id === i), falta = D.total(v) - D.pago(v);
    const info = linhas([...v.itens.map(x=>[`${x.q} × ${esc(x.nome)}`,$$(x.q*x.preco)]),['Total',$$(D.total(v))],['Pago',$$(D.pago(v))]]) + pagsDaVenda(v) + (v.obs?`<p class="rotulo">${esc(v.obs)}</p>`:'') + `<button type="button" class="secundario" data-a="estornar" data-id="${i}">Estornar / corrigir</button>`;
    abrir('Venda de ' + br(v.data), falta ? [['valor','Receber (R$)','money',reais(falta)],['forma','Forma','select','PIX',FORMAS]] : [], falta ? 'Registrar pagamento' : '', f => D.noDia(V.dataVenda, () => D.receber(i, cent(f.valor), f.forma)), info);
  },
  estornar: i => abrir('Estornar venda', [['motivo','Motivo']], 'Estornar', f => D.estornar(i, f.motivo.trim()), '<p class="rotulo">Os produtos desta venda voltam para o estoque.</p>'),
  despesa: () => abrir('Lançar despesa', [['cat','Categoria','select','Embalagens',['Embalagens','Transporte','Entregas','Despesas operacionais','Outras despesas']],['valor','Valor (R$)','money'],['desc','Descrição'],['data','Data','date',V.dataVenda || D.dia()]], 'Lançar', f => D.lancar('saida', f.cat, cent(f.valor), f.desc, f.data)),
  receita: () => abrir('Outra receita', [['valor','Valor (R$)','money'],['desc','Descrição'],['data','Data','date',V.dataVenda || D.dia()]], 'Lançar', f => D.lancar('receita', 'Outra receita', cent(f.valor), f.desc, f.data)),
  mesAnt: () => mudarMes(-1),
  mesProx: () => mudarMes(1),
  dia: d => {
    const r = D.resumo(d,d), f = D.S.fech.find(x => x.data === d);
    const mudou = f && ['fat','entradas','saidas','liquido'].some(k => f.r[k] !== r[k]);
    const cx = D.S.caixa.filter(c => c.data === d && !c.cancelado), vs = r.vendas;
    const itens = vs.slice().reverse().map(v => {
      const formas = [...new Set(D.S.pags.filter(p => p.vendaId === v.id && !p.cancelado).map(p => p.forma))];
      const falta = D.total(v) - D.pago(v);
      return `<button type="button" class="venda" data-a="venda" data-id="${v.id}">
        <span class="topovenda"><em class="${v.tipo}">${v.tipo === 'revenda' ? 'Revenda' : 'Venda'}</em><small class="${falta ? 'ruim' : 'rotulo'}">${falta ? 'Fiado ' + $$(falta) : formas.join(' + ')}${v.cliente ? ' · ' + esc(v.cliente) : ''}</small></span>
        ${v.itens.map(x => { const [nome, ...sabor] = x.nome.split(' · '); return `<span class="itemvenda"><b>${x.q}×</b><span>${esc(nome)}${sabor.length ? `<small>${esc(sabor.join(' · '))}</small>` : ''}</span><span>${$$(x.q * x.preco)}</span></span>`; }).join('')}
      </button>`;
    }).join('');
    abrir((d === D.dia() ? 'Hoje, ' : 'Dia ') + br(d).slice(0,5), [], '', null,
      `<div class="resumodia"><div><small>Vendido</small><b>${$$(r.fat)}</b></div><div><small>Resultado</small><b class="${r.liquido < 0 ? 'ruim' : 'bom'}">${$$(r.liquido)}</b></div></div>` +
      (itens || '<p class="rotulo">Sem vendas neste dia.</p>') +
      `<details><summary>Ver contas do dia</summary>${linhas([...Object.entries(r.formas).map(([k,v])=>['Recebido em '+k,$$(v)]),['Fiado',$$(r.pendente)],['Custo dos produtos',$$(r.cmv)],['Lucro bruto',$$(r.bruto)],['Despesas',$$(r.despesas)],['Perdas',$$(r.perdas)],...cx.map(c=>[`${esc(c.cat)} <small class="rotulo">${esc(c.desc)}</small>`,(c.tipo==='saida'?'− ':'+ ')+$$(c.valor)])])}</details>` +
      (d < D.dia() && !f ? `<button type="button" class="primario" data-a="irDia" data-id="${d}">${V.dataVenda === d ? 'Você já está neste dia' : 'Trabalhar neste dia'}</button><p class="rotulo">Vender, lançar despesa ou receita, dar entrada no estoque e desfazer passam a valer para ${br(d)}.</p>` : '') +
      (f ? `<p class="${mudou?'ruim':'bom'}">${mudou?'Houve alterações depois do fechamento. Reabra e confirme de novo.':'✓ Dia conferido e fechado.'}</p><button type="button" class="secundario" data-a="reabrir" data-id="${d}">Reabrir</button>`
         : d <= D.dia() ? `<button type="button" class="primario" data-a="fecharDia" data-id="${d}">Confirmar fechamento</button>` : ''));
  },
  irDia: d => { V.dataVenda = d >= D.dia() ? '' : d; dlg.close(); desenhar(); avisar(V.dataVenda ? `Pronto: agora você está no dia ${br(d)}. Tudo que lançar ou desfazer vale para ele.` : 'Voltou para hoje.'); },
  hoje: () => { V.dataVenda = ''; desenhar(); avisar('Voltou para hoje.'); },
  fecharDia: d => abrir('Fechar ' + br(d), [], 'Confirmar', () => D.fechar(d), '<p>Você conferiu os valores deste dia?</p>'),
  reabrir: d => abrir('Reabrir fechamento', [['motivo','Motivo']], 'Reabrir', f => D.reabrir(f.motivo.trim(), d)),
  csv: () => {
    const a = V.mes+'-01', b = V.mes+'-31', q = s => { s = String(s ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return `"${s.replace(/"/g,'""')}"`; };
    const t = ['data;tipo;quem;produto;quantidade;preco;custo', ...D.resumo(a,b).vendas.flatMap(v=>v.itens.map(i=>[v.data,v.tipo,q(v.cliente),q(i.nome),i.q,reais(i.preco).replace('.',','),reais(i.custo).replace('.',',')].join(';')))].join('\n');
    copiar('CSV do mês', t);
  },
  backup: () => copiar('Backup', JSON.stringify(D.S)),
  restaurar: () => abrir('Restaurar backup', [['t','Cole o backup (substitui tudo)','area']], 'Restaurar', f => D.restaurar(f.t)),
  apagar: () => abrir('Apagar todos os dados', [['c','Digite APAGAR']], 'Apagar', f => { if (f.c !== 'APAGAR') throw new Error('Digite APAGAR para confirmar.'); D.apagar(); V.cart = {}; })
};
function mudarMes(n) {
  const [a, m] = V.mes.split('-').map(Number);
  V.mes = D.dia(new Date(a, m-1+n, 1)).slice(0,7); desenhar();
}
function copiar(titulo, texto) {
  abrir(titulo, [['t','Conteúdo','area',texto]], '', null);
  const a = dlg.querySelector('textarea'); a.select();
  navigator.clipboard?.writeText(texto).then(() => avisar('Copiado.'), () => avisar('Selecione e copie o texto.'));
}
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if ('fechar' in d) { dlg.close(); if (d.ir) location.hash = d.ir; }
  else if (d.a) ACOES[d.a](d.id);
  else if (d.ir) location.hash = d.ir;
  else if (d.tema) { aplicarTema(d.tema); desenhar(); }
  else if (d.set) { V[d.set] = d.v; V.ponto = -1; if (d.set === 'tipo') V.cart = {}; desenhar(); }
});
tela.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'busca') { V.busca = t.value; document.getElementById('produtos').innerHTML = listaProdutos(); }
  else if (t.dataset.set) V[t.dataset.set] = t.value;
});
tela.addEventListener('change', e => { if (e.target.id === 'fiado') V.fiado = e.target.checked; if (e.target.type === 'date') desenhar(); });
addEventListener('hashchange', () => { dlg.close(); desenhar(true); });
// desempenho: pausa animações com o app em segundo plano e alivia aparelhos fracos
(() => { const h = document.documentElement, n = navigator;
  if ((n.deviceMemory && n.deviceMemory <= 3) || (n.hardwareConcurrency && n.hardwareConcurrency <= 4)) h.classList.add('leve');
  document.addEventListener('visibilitychange', () => h.classList.toggle('parado', document.hidden)); })();
Nuvem.aoMudar(() => { const sf = document.getElementById('selo-falha'), av = Nuvem.aviso(); sf.hidden = !D.falha && !av; if (av) sf.textContent = av; if (rota() === 'ajustes' && !dlg.open) desenhar(); });
addEventListener('beforeinstallprompt', e => { e.preventDefault(); window.pwaPrompt = e; });
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && CONFIG.nuvem) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
Nuvem.iniciar(() => desenhar(true));
