import { mountAt } from '../../lib/mount.js';
import ReportProblemModal from './ReportProblemModal.svelte';

export function install() {
  mountAt(ReportProblemModal, 'report-problem-modal');
}
