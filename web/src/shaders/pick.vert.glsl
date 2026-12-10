attribute float aIndex;
attribute vec3  aPosB;
uniform float uWorldSize;
uniform float uViewportHeight;
uniform float uMix;
varying float vIndex;

void main() {
  vec3 p = mix(position, aPosB, uMix);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uWorldSize * length(modelViewMatrix[0].xyz)
               * projectionMatrix[1][1] * 0.5 * uViewportHeight / -mv.z;
  vIndex = aIndex;
}
