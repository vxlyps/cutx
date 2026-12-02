// Una finestrella che si sposta e si ridimensiona dentro l'app (la mano). Barra in alto per trascinare, angolo in basso a destra per
// cambiare la larghezza (l'altezza segue l'immagine). Si ricorda dove l'ho lasciata. Il resto della logica (disegno, mano) non sa niente di lei.
const MIN_L = 180;
const MAX_L = 720;

// Tiene la finestra dentro lo schermo: { x, y, l } → valori ammessi. Puro, provato dai test.
export function dentro({ x, y, l }, larghezzaSchermo, altezzaSchermo, altezza = 200) {
  const L = Math.max(MIN_L, Math.min(MAX_L, Math.min(l, larghezzaSchermo - 16)));
  return {
    l: L,
    x: Math.max(8, Math.min(larghezzaSchermo - L - 8, x)),
    y: Math.max(8, Math.min(altezzaSchermo - Math.min(altezza, altezzaSchermo - 16) - 8, y)),
  };
}

export function rendiMobile(el, { chiave = 'cutx-finestra-mani', titolo = 'MANO', iniziale = { x: null, y: 96, l: 260 } } = {}) {
  document.body.append(el);
  el.classList.add('finestra-mobile');
  const barra = document.createElement('div');
  barra.className = 'fm-barra';
  const nome = document.createElement('span');
  nome.textContent = titolo;
  barra.append(nome);
  const angolo = document.createElement('span');
  angolo.className = 'fm-angolo';
  angolo.title = 'ridimensiona';
  el.prepend(barra);
  el.append(angolo);

  let stato = { ...iniziale };
  try {
    stato = { ...stato, ...JSON.parse(localStorage.getItem(chiave) ?? '{}') };
  } catch {
    /* niente memoria: va bene lo stesso */
  }
  const applica = () => {
    if (stato.x === null) stato.x = innerWidth - (stato.l ?? 260) - 24; // la prima volta: in alto a destra
    stato = { ...stato, ...dentro(stato, innerWidth, innerHeight, el.offsetHeight || 200) };
    el.style.left = `${stato.x}px`;
    el.style.top = `${stato.y}px`;
    el.style.width = `${stato.l}px`;
  };
  const salva = () => {
    try {
      localStorage.setItem(chiave, JSON.stringify(stato));
    } catch {
      /* idem */
    }
  };
  const trascina = (bersaglio, mossa) => {
    bersaglio.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      bersaglio.setPointerCapture(e.pointerId);
      const x0 = e.clientX;
      const y0 = e.clientY;
      const partenza = { ...stato };
      const muovi = (m) => {
        mossa(partenza, m.clientX - x0, m.clientY - y0);
        applica();
      };
      const fine = () => {
        bersaglio.removeEventListener('pointermove', muovi);
        bersaglio.removeEventListener('pointerup', fine);
        bersaglio.removeEventListener('pointercancel', fine);
        salva();
      };
      bersaglio.addEventListener('pointermove', muovi);
      bersaglio.addEventListener('pointerup', fine);
      bersaglio.addEventListener('pointercancel', fine);
    });
  };
  trascina(barra, (p, dx, dy) => (stato = { ...stato, x: p.x + dx, y: p.y + dy }));
  trascina(angolo, (p, dx) => (stato = { ...stato, l: p.l + dx }));
  addEventListener('resize', applica);
  applica();
  return { applica };
}
