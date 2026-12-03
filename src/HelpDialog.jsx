import React from 'react';

export default function HelpDialog({ onClose, closeRef }) {
  return (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
          <section className="help-dialog" role="dialog" aria-modal="true" aria-labelledby="help-title">
            <button type="button" className="close-button" ref={closeRef} aria-label="Chiudi supporto umano" onClick={() => onClose()}>×</button>
            <p className="eyebrow">Supporto umano</p>
            <h2 id="help-title">Se hai bisogno di una persona.</h2>
            <p className="help-intro">Nesso può aiutarti a mettere in parole ciò che senti, ma è un’IA: nessun professionista segue questa chat e non può intervenire in un’emergenza.</p>

            <div className="help-option">
              <h3>Vorrei parlarne con qualcuno</h3>
              <p>Puoi contattare una persona di cui ti fidi. Se cerchi ascolto telefonico in Italia, i volontari di <strong>Telefono Amico Italia</strong> rispondono al numero nazionale <strong>02 2327 2327</strong>. Non è un servizio di emergenza né una terapia; la chiamata ha il costo previsto dal tuo operatore per un numero fisso.</p>
              <a className="help-call" href="tel:+390223272327">Chiama Telefono Amico ↗</a>
              <a className="help-source" href="https://www.telefonoamico.it/cosa-facciamo/come-contattarci/" target="_blank" rel="noopener noreferrer">Fonte: Telefono Amico Italia ↗</a>
              <p className="help-followup">Per un confronto professionale, puoi rivolgerti al medico di base o al Centro di Salute Mentale della tua ASL.</p>
              <a className="help-source" href="https://www.salute.gov.it/new/it/tema/salute-mentale/la-rete-dei-servizi-la-salute-mentale/" target="_blank" rel="noopener noreferrer">Fonte: Ministero della Salute ↗</a>
            </div>
            <div className="help-option">
              <h3>Sei in pericolo immediato?</h3>
              <p>In Italia chiama il <strong>112</strong> per i servizi di emergenza. Vale in tutte le regioni italiane. Se possibile, avvisa anche una persona vicina.</p>
              <a className="help-call" href="tel:112">Chiama il 112 ↗</a>
              <a className="help-source" href="https://europa.eu/youreurope/citizens/travel/security-and-emergencies/emergency/index_en.htm" target="_blank" rel="noopener noreferrer">Fonte: Unione Europea ↗</a>
            </div>
            <div className="help-option">
              <h3>Stai vivendo violenza o stalking?</h3>
              <p>In Italia il <strong>1522</strong> è un servizio pubblico gratuito, attivo 24 ore su 24, che offre ascolto e orientamento alle vittime. Se c’è pericolo immediato, chiama il 112.</p>
              <a className="help-call" href="tel:1522">Chiama il 1522 ↗</a>
              <a className="help-source" href="https://www.pariopportunita.gov.it/it/numeri-utili/1522-numero-antiviolenza-e-antistalking/" target="_blank" rel="noopener noreferrer">Fonte: Dipartimento per le Pari Opportunità ↗</a>
            </div>
            <p className="help-location">I riferimenti sono per chi si trova in Italia. Se sei altrove, cerca i servizi del luogo in cui ti trovi.</p>
          </section>
        </div>
  );
}
