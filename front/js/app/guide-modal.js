/* "How to read the charts" dialog. */
import { $ } from '../charts/index.js';

const guideModal = $('#guideModal');
$('#openNotes')?.addEventListener('click', () => guideModal?.showModal());
$('#closeGuide')?.addEventListener('click', () => guideModal?.close());
guideModal?.addEventListener('click', (e) => {
  if (e.target === guideModal) guideModal.close();
});
