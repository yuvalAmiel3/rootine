import { Camera } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function TakePhotoButton({ onClick }: { onClick: () => void }) {
  return (
    <Button type="button" size="lg" className="w-full" onClick={onClick}>
      <Camera aria-hidden="true" />
      Take a new photo
    </Button>
  );
}
