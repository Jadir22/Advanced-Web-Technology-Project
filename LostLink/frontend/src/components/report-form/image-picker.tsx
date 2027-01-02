"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { imageError } from "./contract";

export function ImagePicker({ file, onChange }: { file: File | null; onChange: (value: File | null) => void }) {
  const [error, setError] = useState("");
  const [preview, setPreview] = useState("");
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const frame = requestAnimationFrame(() => setPreview(url));
    return () => { cancelAnimationFrame(frame); URL.revokeObjectURL(url); };
  }, [file]);
  function choose(list: FileList | null) {
    if (!list?.length) return;
    const reason = list.length > 1 ? "Select one image." : imageError(list[0]);
    setError(reason);
    onChange(reason ? null : list[0]);
  }
  return (
    <div className="grid gap-2">
      <label htmlFor="photo" className="font-semibold">Item Image <span className="font-normal text-muted-foreground">(optional)</span></label>
      <label className="relative flex min-h-[140px] flex-col items-center justify-center gap-2 rounded-lg border border-dashed bg-muted p-3 text-center text-muted-foreground focus-within:ring-2"
        onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); if (!e.currentTarget.querySelector("input")?.matches(":disabled")) choose(e.dataTransfer.files); }}>
        <input type="file" id="photo" accept="image/png,image/jpeg" className="absolute inset-0 size-full cursor-pointer opacity-0"
          onChange={e => { choose(e.target.files); e.target.value = ""; }} />
        {file && preview ? <Image src={preview} unoptimized alt="Selected item" width={110} height={90} className="max-h-24 object-contain" /> :
          <span className="grid size-10 place-items-center rounded-lg bg-[#eef8ff]"><Image src="/lostlink/report-form/Upload.svg" alt="" width={20} height={20} /></span>}
        <span className="max-w-full wrap-anywhere"><strong className="font-semibold text-brand-blue">{file?.name || "Click to upload"}</strong> {file ? "· Click to replace" : "or drag and drop an image"}</span>
        <span className="text-xs">JPG or PNG, up to 5 MB. Hide any sensitive information.</span>
      </label>
      {error && <p role="alert" className="text-red-700">{error} No image selected.</p>}
      {file && <button type="button" className="justify-self-start text-red-700 underline" onClick={() => { onChange(null); setPreview(""); }}>Remove image</button>}
    </div>
  );
}
