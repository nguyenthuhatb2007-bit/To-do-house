import 'dotenv/config';
import { buildImportantTasksAlertEmail, sendEmail } from '../services/email.js';
import { env } from '../lib/env.js';

async function main() {
  const to = process.argv[2] || env.gmailUser || 'demo@example.com';
  const content = buildImportantTasksAlertEmail({
    displayName: 'Người Dùng Test',
    dailyTasks: [
      { title: 'Hoàn thành báo cáo <script>alert(1)</script>', dueDateStr: '2026-12-25', isOverdue: false },
      { title: 'Nộp bài tập quá hạn', dueDateStr: '2026-12-24', isOverdue: true },
    ],
    weeklyTasks: [{ title: 'Tổng kết KPI tuần', dueDateStr: '2026-12-27', isOverdue: false }],
    appUrl: env.clientUrl,
  });

  console.log(`Sending test email via provider "${env.emailProvider}" to "${to}"...`);
  await sendEmail({ to, ...content });
  console.log('Done!');
}

main().catch((err) => {
  console.error('Test email failed:', err);
  process.exit(1);
});
