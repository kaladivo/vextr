import { useState } from "react";
import { cast } from "@/ui/art/cast";
import { ArtBox } from "@/ui/art/ArtBox";
import { Button } from "@/ui/Button";
import { RevealPerson } from "@/ui/people/RevealPerson";
import { Example } from "./Example";
import { photos } from "./examples";

const steps = ["Shut", "They asked", "Both open"] as const;

export function MotionPart() {
  const [step, setStep] = useState(0);
  return (
    <Example title={`Reveal: ${steps[step]}`}>
      <ArtBox height={232} decorates={false}>
        <RevealPerson look={cast.greenBobble} size={232} theirs={step > 0} yours={step > 1} photo={photos.ondrej} />
      </ArtBox>
      {steps.map((label, index) => (
        <Button key={label} kind="quiet" small label={label} onPress={() => setStep(index)} />
      ))}
    </Example>
  );
}
