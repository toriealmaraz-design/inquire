'use client'

import { useEffect, useRef } from 'react'

const vertexShader = `
  attribute vec2 position;
  void main() {
    gl_Position = vec4(position, 0.0, 1.0);
  }
`

const fragmentShader = `
  precision highp float;
  uniform vec2 resolution;
  uniform float time;

  void main() {
    vec2 uv = gl_FragCoord.xy / resolution.xy;
    vec2 p = (uv - 0.5) * vec2(resolution.x / resolution.y, 1.0);
    float t = time * 0.16;
    vec2 a = vec2(sin(t * 0.8) * 0.34, cos(t * 0.6) * 0.2);
    vec2 b = vec2(cos(t * 0.5 + 1.8) * 0.38, sin(t * 0.7 + 2.0) * 0.3);
    float glowA = 0.2 / (0.18 + length(p - a) * 1.15);
    float glowB = 0.14 / (0.16 + length(p - b) * 1.2);
    vec3 base = vec3(0.016, 0.055, 0.078);
    vec3 cyan = vec3(0.12, 0.52, 0.66);
    vec3 blue = vec3(0.05, 0.30, 0.42);
    vec3 color = base + cyan * glowA + blue * glowB;
    float vignette = smoothstep(1.25, 0.15, length(p * vec2(0.7, 1.0)));
    gl_FragColor = vec4(color * (0.74 + 0.26 * vignette), 1.0);
  }
`

function createShader(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader)
    return null
  }
  return shader
}

export function ShaderGradient() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const gl = canvas?.getContext('webgl', { alpha: true, antialias: false })
    if (!canvas || !gl) return

    const vertex = createShader(gl, gl.VERTEX_SHADER, vertexShader)
    const fragment = createShader(gl, gl.FRAGMENT_SHADER, fragmentShader)
    if (!vertex || !fragment) return

    const program = gl.createProgram()
    if (!program) return
    gl.attachShader(program, vertex)
    gl.attachShader(program, fragment)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return

    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW)
    gl.useProgram(program)
    const position = gl.getAttribLocation(program, 'position')
    gl.enableVertexAttribArray(position)
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)
    const resolution = gl.getUniformLocation(program, 'resolution')
    const time = gl.getUniformLocation(program, 'time')
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    let start = performance.now()

    const render = (now: number) => {
      const width = Math.min(window.innerWidth, 1800)
      const height = Math.min(canvas.parentElement?.scrollHeight ?? window.innerHeight, 5000)
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5)
      const targetWidth = Math.round(width * pixelRatio)
      const targetHeight = Math.round(height * pixelRatio)
      if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
        canvas.width = targetWidth
        canvas.height = targetHeight
        gl.viewport(0, 0, targetWidth, targetHeight)
      }
      gl.uniform2f(resolution, targetWidth, targetHeight)
      gl.uniform1f(time, reducedMotion.matches ? 0 : (now - start) / 1000)
      gl.drawArrays(gl.TRIANGLES, 0, 6)
      if (!reducedMotion.matches) frame = requestAnimationFrame(render)
    }

    render(start)
    const onMotionChange = () => {
      cancelAnimationFrame(frame)
      start = performance.now()
      render(start)
    }
    reducedMotion.addEventListener('change', onMotionChange)
    return () => {
      cancelAnimationFrame(frame)
      reducedMotion.removeEventListener('change', onMotionChange)
      gl.deleteBuffer(buffer)
      gl.deleteProgram(program)
      gl.deleteShader(vertex)
      gl.deleteShader(fragment)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0"
      style={{
        background: 'radial-gradient(ellipse at 28% 18%, rgba(52, 184, 229, .28), transparent 48%), radial-gradient(ellipse at 82% 34%, rgba(21, 124, 158, .26), transparent 50%)',
      }}
    />
  )
}
