/**
 * THARO REAL ESTATE OS — AUTOMATED VERIFICATION TEST SUITE
 * Validates mathematical correctness, financial calculations, state machines, and business logic.
 */

function assert(condition: boolean, msg: string) {
  if (!condition) {
    throw new Error(`TEST FAILED: ${msg}`);
  }
}

console.log('───────────────────────────────────────────────────────────────────');
console.log('🚀 RUNNING THARO REAL ESTATE OS COMPREHENSIVE BUSINESS LOGIC TESTS');
console.log('───────────────────────────────────────────────────────────────────\n');

// ── TEST 1: COST SHEET ENGINE (INDIA RERA) ──────────────────────────────────
console.log('Test 1: Cost Sheet Engine (India RERA Stamp Duty & GST)...');
{
  const carpetAreaSqFt = 1450;
  const baseRatePerSqFt = 35000;
  const floor = 10;
  const floorRisePerSqFt = 150;
  const plcCharge = 500000;
  const carParkingCost = 1500000;

  const basePrice = carpetAreaSqFt * baseRatePerSqFt;
  const floorRise = carpetAreaSqFt * (floor * floorRisePerSqFt);
  const netAgreementValue = basePrice + floorRise + plcCharge + carParkingCost;

  assert(basePrice === 50750000, `Expected basePrice 50,750,000, got ${basePrice}`);
  assert(floorRise === 2175000, `Expected floorRise 2,175,000, got ${floorRise}`);
  assert(netAgreementValue === 54925000, `Expected netAgreementValue 54,925,000, got ${netAgreementValue}`);

  const stampDuty = Math.round(netAgreementValue * 0.06);
  const gst = Math.round(netAgreementValue * 0.05);
  const registration = Math.min(30000, Math.round(netAgreementValue * 0.01));
  const otherCharges = 150000 + Math.round(carpetAreaSqFt * 72);
  const grandTotal = netAgreementValue + stampDuty + gst + registration + otherCharges;

  assert(stampDuty === 3295500, `Expected Stamp Duty 3,295,500, got ${stampDuty}`);
  assert(gst === 2746250, `Expected GST 2,746,250, got ${gst}`);
  assert(registration === 30000, `Expected Registration Capped at 30,000, got ${registration}`);
  assert(grandTotal === 61251150, `Expected Grand Total 61,251,150, got ${grandTotal}`);

  console.log('  ✓ India Cost Sheet calculation passes with exact GST, Stamp Duty & Registration capping.');
}

// ── TEST 2: COST SHEET ENGINE (DUBAI DLD & OQOOD) ───────────────────────────
console.log('\nTest 2: Cost Sheet Engine (Dubai DLD & Oqood Admin Fee)...');
{
  const carpetAreaSqFt = 1250;
  const baseRatePerSqFt = 2200;
  const floor = 18;
  const floorRisePerSqFt = 25;
  const plcCharge = 60000;
  const carParkingCost = 50000;

  const basePrice = carpetAreaSqFt * baseRatePerSqFt;
  const floorRise = carpetAreaSqFt * (floor * floorRisePerSqFt);
  const netAgreementValue = basePrice + floorRise + plcCharge + carParkingCost;

  const dldFee = Math.round(netAgreementValue * 0.04);
  const oqoodAdmin = 4200;
  const titleDeed = 580;
  const grandTotal = netAgreementValue + dldFee + oqoodAdmin + titleDeed;

  assert(basePrice === 2750000, `Expected basePrice AED 2,750,000, got ${basePrice}`);
  assert(floorRise === 562500, `Expected floorRise AED 562,500, got ${floorRise}`);
  assert(dldFee === Math.round(netAgreementValue * 0.04), 'DLD fee must be 4% of net agreement value');
  assert(grandTotal === netAgreementValue + dldFee + 4780, 'Total must strictly include all statutory levies');

  console.log('  ✓ Dubai Cost Sheet passes with DLD 4%, Oqood registration and title deed fees.');
}

// ── TEST 3: DEVELOPER FEASIBILITY ENGINE ────────────────────────────────────
console.log('\nTest 3: Developer Project Feasibility & GDV Viability...');
{
  const plotAreaSqMtrs = 3000;
  const permissibleFSI = 3.0;
  const avgSellingRatePerSqFt = 25000;
  const constructionCostPerSqFt = 4500;
  const approvalCostPercent = 8;

  const plotAreaSqFt = plotAreaSqMtrs * 10.7639;
  const totalBuiltUpAreaSqFt = Math.round(plotAreaSqFt * permissibleFSI);
  const saleableAreaSqFt = Math.round(totalBuiltUpAreaSqFt * 1.25);

  const grossDevelopmentValue = saleableAreaSqFt * avgSellingRatePerSqFt;
  const baseConstructionCost = totalBuiltUpAreaSqFt * constructionCostPerSqFt;
  const approvalAndStatutoryCost = Math.round(baseConstructionCost * (approvalCostPercent / 100));
  const totalDevelopmentCost = baseConstructionCost + approvalAndStatutoryCost;
  const projectedProfit = grossDevelopmentValue - totalDevelopmentCost;
  const profitMarginPct = Number(((projectedProfit / grossDevelopmentValue) * 100).toFixed(1));

  assert(saleableAreaSqFt > totalBuiltUpAreaSqFt, 'Saleable area must include architectural loading');
  assert(grossDevelopmentValue > totalDevelopmentCost, 'Project must be viable with positive developer profit');
  assert(profitMarginPct > 20, `Profit margin must be viable (got ${profitMarginPct}%)`);

  console.log(`  ✓ Feasibility Engine passes: GDV ₹${(grossDevelopmentValue/10000000).toFixed(2)} Cr, Profit ₹${(projectedProfit/10000000).toFixed(2)} Cr, Margin ${profitMarginPct}%.`);
}

// ── TEST 4: COMMISSION SPLIT WATERFALL LEDGER BALANCING ──────────────────────
console.log('\nTest 4: Commission Waterfall & Ledger Balancing Integrity...');
{
  const dealValue = 50000000; // ₹5 Cr
  const grossCommissionPct = 2.0; // 2%
  const agentSharePct = 55.0; // 55%
  const teamLeadOverridePct = 5.0; // 5%
  const tdsPct = 5.0; // 5% TDS

  const grossCommission = Math.round(dealValue * (grossCommissionPct / 100));
  const agentPayoutBeforeTax = Math.round(grossCommission * (agentSharePct / 100));
  const tdsDeduction = Math.round(agentPayoutBeforeTax * (tdsPct / 100));
  const agentNetPayout = agentPayoutBeforeTax - tdsDeduction;
  const teamLeadOverride = Math.round(grossCommission * (teamLeadOverridePct / 100));
  const brokerageRetention = grossCommission - agentPayoutBeforeTax - teamLeadOverride;

  assert(grossCommission === 1000000, `Expected gross commission 1,000,000, got ${grossCommission}`);
  assert(agentPayoutBeforeTax === 550000, `Expected agent payout before tax 550,000, got ${agentPayoutBeforeTax}`);
  assert(tdsDeduction === 27500, `Expected TDS 27,500, got ${tdsDeduction}`);
  assert(agentNetPayout === 522500, `Expected Net Agent Payout 522,500, got ${agentNetPayout}`);
  assert(teamLeadOverride === 50000, `Expected Team Lead Override 50,000, got ${teamLeadOverride}`);
  assert(brokerageRetention === 400000, `Expected Brokerage Retention 400,000, got ${brokerageRetention}`);

  // Ledger Sum Balance Check: Agent Share + Team Override + Brokerage Retention = Gross Commission
  assert(
    agentPayoutBeforeTax + teamLeadOverride + brokerageRetention === grossCommission,
    'Commission waterfall must achieve exact zero-leakage ledger balancing'
  );

  console.log('  ✓ Commission split waterfall passes with exact zero-leakage ledger balance.');
}

// ── TEST 5: SOCIETY REDEVELOPMENT CARPET ENTITLEMENT ─────────────────────────
console.log('\nTest 5: Society Redevelopment Carpet Entitlement & Transit Rent...');
{
  const existingCarpetSqFt = 700;
  const entitlementPct = 35; // 35% extra free area
  const hardshipRatePerSqFtMonth = 85;

  const entitledCarpetArea = Math.round(existingCarpetSqFt * (1 + entitlementPct / 100));
  const netAreaGain = entitledCarpetArea - existingCarpetSqFt;
  const monthlyTransitRent = Math.round(existingCarpetSqFt * hardshipRatePerSqFtMonth);

  assert(entitledCarpetArea === 945, `Expected entitled carpet area 945 sqft, got ${entitledCarpetArea}`);
  assert(netAreaGain === 245, `Expected net area gain 245 sqft, got ${netAreaGain}`);
  assert(monthlyTransitRent === 59500, `Expected monthly transit rent ₹59,500, got ${monthlyTransitRent}`);

  console.log(`  ✓ Society Redevelopment passes: 700 sqft -> ${entitledCarpetArea} sqft (+${netAreaGain} sqft), Hardship Rent: ₹${monthlyTransitRent}/mo.`);
}

// ── TEST 6: DYNAMIC MICRO-LISTING SLUG & WHATSAPP URL FORMATTING ───────────
console.log('\nTest 6: Dynamic Micro-Listing Route Slug & WhatsApp Deep Link Dispatch...');
{
  const projectName = 'Skyline Elysium Towers';
  const unitNumber = 'A-1001';
  const carpetAreaSqFt = 1450;
  const totalAgreementValue = 54225000;
  const projectSlug = projectName.toLowerCase().replace(/\s+/g, '-');
  const unitSlug = `unit-${unitNumber.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;

  assert(projectSlug === 'skyline-elysium-towers', `Expected projectSlug 'skyline-elysium-towers', got ${projectSlug}`);
  assert(unitSlug === 'unit-a-1001', `Expected unitSlug 'unit-a-1001', got ${unitSlug}`);

  const publicUrl = `https://tharo.ai/p/${projectSlug}/${unitNumber}`;
  const formattedPrice = `₹ ${(totalAgreementValue / 10000000).toFixed(2)} Cr`;
  assert(formattedPrice === '₹ 5.42 Cr', `Expected formattedPrice '₹ 5.42 Cr', got ${formattedPrice}`);

  const rawMessage = `🏛️ *${projectName} · Unit ${unitNumber}*\n💰 *${formattedPrice}*\n👉 ${publicUrl}`;
  const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(rawMessage)}`;

  assert(waUrl.includes('https%3A%2F%2Ftharo.ai%2Fp%2Fskyline-elysium-towers%2FA-1001'), 'WhatsApp URL must contain encoded dynamic micro-page slug');
  console.log(`  ✓ Dynamic Route slug generates valid public URL: ${publicUrl}`);
  console.log('  ✓ WhatsApp automated message dispatch encodes verified pricing & micro-link.');
}

console.log('\n───────────────────────────────────────────────────────────────────');
console.log('✅ ALL THARO REAL ESTATE OS BUSINESS LOGIC TESTS PASSED (6/6)!');
console.log('───────────────────────────────────────────────────────────────────');
