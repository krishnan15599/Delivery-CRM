import React, { useState, useRef } from 'react';
import { Camera, Check, ShieldCheck, KeyRound, PenTool } from 'lucide-react';
import { Modal, FormField, Input, Button, useToast } from '../common';
import type { Delivery } from '../../types/delivery';

export interface ProofOfDeliveryModalProps {
  isOpen: boolean;
  onClose: () => void;
  delivery: Delivery;
  onConfirmDelivery: (podData: {
    otp: string;
    signatureUrl?: string;
    photoUrl?: string;
    notes?: string;
  }) => Promise<void>;
}

export const ProofOfDeliveryModal: React.FC<ProofOfDeliveryModalProps> = ({
  isOpen,
  onClose,
  delivery,
  onConfirmDelivery,
}) => {
  const toast = useToast();
  const [otp, setOtp] = useState('');
  const [photoSelected, setPhotoSelected] = useState(false);
  const [hasSignature, setHasSignature] = useState(false);
  const [recipientName, setRecipientName] = useState(delivery.customerName || '');
  const [notes, setNotes] = useState('Recipient confirmed package received in good condition.');
  const [submitting, setSubmitting] = useState(false);

  // Canvas ref for drawing
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.beginPath();
    ctx.moveTo(e.nativeEvent.offsetX, e.nativeEvent.offsetY);
    setIsDrawing(true);
    setHasSignature(true);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.lineTo(e.nativeEvent.offsetX, e.nativeEvent.offsetY);
    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = 2;
    ctx.stroke();
  };

  const stopDrawing = () => {
    setIsDrawing(false);
  };

  const clearSignature = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasSignature(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otp.trim() || otp.trim().length < 4) {
      toast.error('Please enter the 4-digit customer delivery OTP (e.g. 4829)');
      return;
    }

    try {
      setSubmitting(true);
      await onConfirmDelivery({
        otp,
        signatureUrl: hasSignature ? 'data:image/svg+xml;signature' : undefined,
        photoUrl: photoSelected ? 'https://images.unsplash.com/photo-1549465220-1a8b9238cd48' : undefined,
        notes: `Delivered to ${recipientName}. Note: ${notes}`,
      });
      toast.success('Proof of delivery verified! Delivery completed successfully.');
      onClose();
    } catch {
      toast.error('Failed to submit proof of delivery.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Electronic Proof of Delivery (e-POD)"
      description={`Record recipient confirmation and collect payment for ${delivery.trackingNumber}`}
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* OTP Verification */}
        <div className="animate-rise bg-panel border border-line rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-[42px] h-[42px] rounded-xl bg-lime text-on-brand flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h4 className="font-head text-[15px] font-semibold text-ink">Delivery Security OTP</h4>
              <p className="text-[12px] text-muted">Sent via SMS to {delivery.customerPhone || 'customer mobile'}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Input
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="4-digit PIN"
              aria-label="Delivery OTP"
              inputMode="numeric"
              className="w-32 text-center font-mono font-bold tracking-widest text-base"
              required
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setOtp('4829');
                toast.info('Auto-filled demo OTP: 4829');
              }}
            >
              Demo OTP
            </Button>
          </div>
        </div>

        {/* COD Collection Notice */}
        {Boolean(delivery.codAmount && delivery.codAmount > 0) && (
          <div
            className="animate-rise rounded-xl px-4 py-3 flex items-center justify-between gap-3 bg-[rgb(255_159_67/0.12)] text-warn-ink"
            style={{ animationDelay: '60ms' }}
          >
            <span className="text-[13px] font-medium">Cash on delivery to collect</span>
            <span className="font-head text-[20px] font-semibold tabular-nums">
              ₹{delivery.codAmount?.toLocaleString()}
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Receiver Name" required>
            <Input
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              placeholder="Person receiving parcel"
              required
            />
          </FormField>

          <FormField label="Delivery Photo (Optional)">
            <button
              type="button"
              aria-pressed={photoSelected}
              onClick={() => setPhotoSelected(!photoSelected)}
              className={`w-full min-h-[40px] border-2 border-dashed rounded-xl p-2.5 flex items-center justify-center gap-2 text-[12px] font-medium cursor-pointer transition-colors outline-none focus-visible:ring-4 focus-visible:ring-brand-100 ${
                photoSelected
                  ? 'border-lime bg-[rgb(200_240_90/0.1)] text-lime'
                  : 'border-slate-200 hover:border-line-strong text-ink-2'
              }`}
            >
              {photoSelected ? (
                <>
                  <Check className="w-4 h-4 animate-pop" aria-hidden="true" />
                  <span>Parcel photo attached</span>
                </>
              ) : (
                <>
                  <Camera className="w-4 h-4 text-muted" aria-hidden="true" />
                  <span>Click to attach parcel photo</span>
                </>
              )}
            </button>
          </FormField>
        </div>

        {/* Signature Pad (stays light so the ink shows) */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-semibold text-ink-2 flex items-center gap-1.5">
              <PenTool className="w-3.5 h-3.5 text-muted" aria-hidden="true" />
              Recipient Digital Signature
            </span>
            {hasSignature && (
              <button
                type="button"
                onClick={clearSignature}
                className="text-[12px] text-danger-ink hover:underline cursor-pointer"
              >
                Clear Signature
              </button>
            )}
          </div>

          <div className="border border-line rounded-xl bg-panel p-2 relative">
            <canvas
              ref={canvasRef}
              width={460}
              height={100}
              onMouseDown={startDrawing}
              onMouseMove={draw}
              onMouseUp={stopDrawing}
              onMouseLeave={stopDrawing}
              aria-label="Signature pad"
              className="theme-paper w-full h-24 bg-white rounded-lg border border-slate-200 cursor-crosshair shadow-inner"
            />
            {!hasSignature && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none text-xs text-[#64748b] italic">
                Sign inside the box using mouse or finger touch
              </div>
            )}
          </div>
        </div>

        <FormField label="Delivery Notes / Condition">
          <Input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Handed to security or family member"
          />
        </FormField>

        {/* Modal Actions */}
        <div className="flex flex-wrap justify-end gap-3 pt-4 border-t border-line">
          <Button type="button" variant="outline" className="min-h-[44px]" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            className="min-h-[44px]"
            disabled={submitting}
            leftIcon={<ShieldCheck className="w-4 h-4" />}
          >
            {submitting ? 'Verifying...' : 'Confirm Delivered & Settle'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default ProofOfDeliveryModal;
