'use client';

import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Code2,
  Copy,
  FileCode2,
} from 'lucide-react';
import {
  ESCROW_TEMPLATES,
  getCompiledArtifact,
  type EscrowTemplateId,
} from '@/lib/contracts/templates';
import { LITVM_NETWORK } from '@/lib/litvm';
import { SolidityCodeBlock } from './SolidityCodeBlock';
import { useToast } from './ToastContext';

const ETHERS_SNIPPET = `import { ethers } from "ethers";
import EscrowABI from "./SimpleMilestoneEscrow.abi.json";

const ESCROW_ADDRESS = "0xYourDeployedEscrowAddress";

// 1. Connect wallet & switch to LitVM LiteForge (Chain ID 4441)
const provider = new ethers.BrowserProvider(window.ethereum);
await provider.send("wallet_switchEthereumChain", [{ chainId: "0x1159" }]);
const signer = await provider.getSigner();

const escrow = new ethers.Contract(ESCROW_ADDRESS, EscrowABI, signer);

// 2. Fund escrow with native zkLTC (omit { value } for ERC-20)
const fundTx = await escrow.fund({ value: ethers.parseEther("5.0") });
await fundTx.wait();

// 3. Release milestone #0 to payee (payer-only)
const releaseTx = await escrow.release(0);
await releaseTx.wait();

// 4. Refund remaining funds after deadline passes (payer-only)
// const refundTx = await escrow.refund();
// await refundTx.wait();`;

const RPC_SNIPPET = `// Read escrow state directly from LitVM LiteForge RPC (no wallet required)
const response = await fetch("${LITVM_NETWORK.rpcUrl}", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "eth_call",
    params: [
      {
        to: "0xYourDeployedEscrowAddress",
        // Function selector for getSummary()
        data: "0x4051ddac"
      },
      "latest"
    ]
  })
});

const { result } = await response.json();
console.log("Raw ABI-encoded summary:", result);`;

const CHECKLIST = [
  { step: '01', title: 'Connect wallet', desc: 'Discover MetaMask, Rabby, or Coinbase Wallet via EIP-6963 and switch to Chain ID 4441.' },
  { step: '02', title: 'Approve zkLTC / ERC-20', desc: 'Native zkLTC is passed via msg.value. For ERC-20 escrow, call token.approve(escrow, amount) first.' },
  { step: '03', title: 'Fund escrow', desc: 'Call fund() from the payer address to transition the contract state from Created to Funded.' },
  { step: '04', title: 'Release or refund', desc: 'Call release(index) per milestone, or refund()/autoRelease() once the immutable deadline elapses.' },
];

export function DevelopersView() {
  const { pushToast } = useToast();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [selectedAbiTpl, setSelectedAbiTpl] = useState<EscrowTemplateId>('simple-milestone');
  const [abiOpen, setAbiOpen] = useState(false);

  const artifact = getCompiledArtifact(selectedAbiTpl);
  const abiText = JSON.stringify(artifact.abi, null, 2);

  const handleCopy = async (key: string, label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      pushToast({
        variant: 'success',
        title: `${label} copied`,
        durationMs: 2200,
      });
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      pushToast({ variant: 'error', title: 'Copy failed' });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="pb-6 border-b border-white/[0.08] space-y-1.5">
        <h1 className="text-2xl md:text-[28px] font-semibold tracking-[-0.02em] text-[#F5F5F7]">
          For Developers — SDK & API Docs
        </h1>
        <p className="text-[15px] text-[#A1A1AA] max-w-2xl">
          Drop EscrowKit escrows into any dApp or backend using ethers.js v6 or direct LitVM
          LiteForge JSON-RPC calls.
        </p>
      </div>

      {/* Integration Checklist */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {CHECKLIST.map((item) => (
          <div
            key={item.step}
            className="rounded-xl border border-white/[0.08] bg-[#141416] p-5 space-y-2"
          >
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="text-[#C6F432]">{item.step}</span>
              <CheckCircle2 className="w-3.5 h-3.5 text-[#22C55E]" />
            </div>
            <h2 className="text-[14px] font-semibold text-[#F5F5F7]">{item.title}</h2>
            <p className="text-xs text-[#A1A1AA] leading-relaxed">{item.desc}</p>
          </div>
        ))}
      </section>

      {/* Snippet 1: JavaScript / ethers.js v6 */}
      <section className="rounded-xl border border-white/[0.08] bg-[#141416] overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Code2 className="w-4 h-4 text-[#C6F432]" />
            <h2 className="text-[15px] font-semibold text-[#F5F5F7]">
              ethers.js v6 Integration (Connect · Fund · Release · Refund)
            </h2>
          </div>
          <button
            type="button"
            onClick={() => void handleCopy('ethers', 'ethers.js snippet', ETHERS_SNIPPET)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#F5F5F7] bg-[#1C1C1F] hover:bg-white/[0.1] border border-white/[0.08] rounded-md cursor-pointer"
          >
            {copiedKey === 'ethers' ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#22C55E]" />
                Copied
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-[#A1A1AA]" />
                Copy Code
              </>
            )}
          </button>
        </div>
        <div className="bg-[#0A0A0B] p-5 overflow-x-auto">
          <SolidityCodeBlock code={ETHERS_SNIPPET} language="solidity" />
        </div>
      </section>

      {/* Snippet 2: REST / JSON-RPC Read Example */}
      <section className="rounded-xl border border-white/[0.08] bg-[#141416] overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileCode2 className="w-4 h-4 text-[#8B5CF6]" />
            <h2 className="text-[15px] font-semibold text-[#F5F5F7]">
              JSON-RPC State Reader (Read Escrow Summary)
            </h2>
          </div>
          <button
            type="button"
            onClick={() => void handleCopy('rpc', 'JSON-RPC snippet', RPC_SNIPPET)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#F5F5F7] bg-[#1C1C1F] hover:bg-white/[0.1] border border-white/[0.08] rounded-md cursor-pointer"
          >
            {copiedKey === 'rpc' ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#22C55E]" />
                Copied
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-[#A1A1AA]" />
                Copy Code
              </>
            )}
          </button>
        </div>
        <div className="bg-[#0A0A0B] p-5 overflow-x-auto">
          <SolidityCodeBlock code={RPC_SNIPPET} language="solidity" />
        </div>
      </section>

      {/* Collapsible Contract ABI Viewer */}
      <section className="rounded-xl border border-white/[0.08] bg-[#141416] overflow-hidden">
        <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-[15px] font-semibold text-[#F5F5F7]">Deployed Contract ABI</h2>
            <select
              value={selectedAbiTpl}
              aria-label="Select contract ABI"
              onChange={(e) => setSelectedAbiTpl(e.target.value as EscrowTemplateId)}
              className="px-2.5 py-1.5 bg-[#0A0A0B] border border-white/[0.08] rounded-md text-xs font-mono text-[#F5F5F7]"
            >
              {ESCROW_TEMPLATES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.contractName}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopy('abi', `${artifact.contractName} ABI`, abiText)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#F5F5F7] bg-[#1C1C1F] hover:bg-white/[0.1] border border-white/[0.08] rounded-md cursor-pointer"
            >
              {copiedKey === 'abi' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#22C55E]" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#A1A1AA]" />
                  Copy ABI
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setAbiOpen((v) => !v)}
              aria-expanded={abiOpen}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#A1A1AA] hover:text-[#F5F5F7] cursor-pointer"
            >
              {abiOpen ? 'Hide ABI' : 'Show ABI'}
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-200 ${
                  abiOpen ? 'rotate-180 text-[#C6F432]' : ''
                }`}
              />
            </button>
          </div>
        </div>

        {abiOpen && (
          <div className="border-t border-white/[0.08] bg-[#0A0A0B] p-5 max-h-[420px] overflow-auto">
            <SolidityCodeBlock code={abiText} language="json" />
          </div>
        )}
      </section>
    </div>
  );
}
