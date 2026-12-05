/* اختبارات القبول المالية — تُحقن كـ ExecuteAsyncScript في الصفحة (Firefox Marionette أو Electron CDP).
   النتيجة تُعاد عبر callback عبر arguments[arguments.length - 1]. */
const cb = arguments[arguments.length - 1];
(async () => {
  const out = [];
  const check = (name, cond, info) => out.push({ name, pass: !!cond, info: info == null ? '' : String(info).slice(0, 140) });
  try {
    for (const s of STORES) await DB.clear(s);
    await seedIfEmpty(); await reload();
    const data = () => STATE.data;
    const w = data().wallets;
    const catIn = data().categories.find(c => c.kind === 'income').id;
    const catEx = data().categories.find(c => c.kind === 'expense').id;
    const base = { currency: 'ILS', paymentMethod: 'cash', note: '', tags: [], time: '10:00', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    const tx = (o) => DB.put('transactions', Object.assign({ id: uid('tx') }, base, o));

    await tx({ type: 'income', amount: 50000, categoryId: catIn, walletId: w[0].id, date: todayISO() });
    await tx({ type: 'expense', amount: 10000, categoryId: catEx, walletId: w[0].id, date: todayISO() });
    await reload(); let st = ACCT.stats(data().transactions);
    check('دخل 500 ومصروف 100 → صافي 400', st.income === 50000 && st.expense === 10000 && st.net === 40000);

    await reload(); const e = data().transactions.find(t => t.type === 'expense'); e.amount = 20000; await DB.put('transactions', e); await reload();
    check('تعديل المصروف → صافي 300', ACCT.stats(data().transactions).net === 30000);
    await reload(); await DB.del('transactions', data().transactions.find(t => t.type === 'expense').id); await reload();
    check('حذف المعاملة → صافي 500', ACCT.stats(data().transactions).net === 50000);

    const p = { id: uid('person'), name: 'أحمد', phone: '', email: '', note: '', addedDate: todayISO(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    await DB.put('people', p);
    await tx({ type: 'income', amount: 10000, categoryId: catIn, walletId: w[0].id, personId: p.id, date: todayISO() });
    await tx({ type: 'expense', amount: 3000, categoryId: catEx, walletId: w[0].id, personId: p.id, date: todayISO() });
    await reload();
    const ps = ACCT.personStats(p.id, data());
    check('شخص: صافي +70', ps.net === 7000 && ps.received === 10000 && ps.paid === 3000);
    check('لا سجلات مكررة للشخص', data().transactions.filter(t => t.personId === p.id).length === 2);

    const statsBeforeDebt = ACCT.stats(data().transactions);
    const d1 = { id: uid('debt'), kind: 'payable', personId: p.id, amount: 20000, createdDate: todayISO(), dueDate: null, title: '', note: '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    const d2 = Object.assign({}, d1, { id: uid('debt'), kind: 'receivable', amount: 15000 });
    await DB.put('debts', d1); await DB.put('debts', d2);
    await DB.put('debtPayments', { id: uid('pay'), debtId: d1.id, amount: 5000, date: todayISO(), note: '', createdAt: new Date().toISOString() });
    await DB.put('debtPayments', { id: uid('pay'), debtId: d2.id, amount: 15000, date: todayISO(), note: '', createdAt: new Date().toISOString() });
    await reload();
    check('سداد جزئي: متبقي 150', ACCT.debtRemaining(d1, data()) === 15000);
    check('سداد كامل: الحالة مسدد', ACCT.debtRemaining(d2, data()) === 0 && ACCT.debtStatus(d2, data()) === 'settled');
    const s2 = ACCT.stats(data().transactions);
    check('الديون لا تغيّر الإحصائيات', s2.income === statsBeforeDebt.income && s2.expense === statsBeforeDebt.expense);

    await reload();
    const b1 = ACCT.walletBalance(w[0].id, data()), b2 = ACCT.walletBalance(w[1].id, data());
    const wealth = ACCT.totalWealth(data()), stT = ACCT.stats(data().transactions);
    await tx({ type: 'transfer', amount: 10000, walletId: w[0].id, toWalletId: w[1].id, categoryId: null, date: todayISO() }); await reload();
    check('تحويل: خصم/إضافة متطابقان', ACCT.walletBalance(w[0].id, data()) === b1 - 10000 && ACCT.walletBalance(w[1].id, data()) === b2 + 10000);
    check('تحويل لا يغيّر الثروة ولا الدخل/المصروف', ACCT.totalWealth(data()) === wealth && ACCT.stats(data().transactions).income === stT.income);

    const backup = JSON.parse(JSON.stringify(await createBackup()));
    const v = validateBackup(backup);
    check('نسخة احتياطية صالحة', v.ok, v.errors.join(','));
    check(' نسخة تحتوي كل المخازن', STORES.every(s => Array.isArray(backup.data[s])));
    await restoreBackup(backup); await reload();
    check('استعادة: المعاملات والأشخاص والديون', data().transactions.length === 4 && data().people.length === 1 && data().debts.length === 2, `${data().transactions.length}/${data().people.length}/${data().debts.length}`);
    check('استعادة: السدادات محفوظة', data().debtPayments.length === 2);
    check('فحص السلامة', checkIntegrity(data()).length === 0);
    for (const s of STORES) await DB.clear(s);
    await seedIfEmpty(); await reload();
  } catch (err) { out.push({ name: 'EXCEPTION', pass: false, info: (err && err.message) + ' | ' + ((err && err.stack) || '').slice(0, 160) }); }
  cb(JSON.stringify(out, null, 1));
})();
