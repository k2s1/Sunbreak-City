import * as T from 'three'
import { CastView } from './cast.js'
import { softDot } from './art.js'
import { PLAYER } from './crowd.js'
import { clamp, mix, smooth } from './math.js'

function backdrop(target) {
  const mesh=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    depthTest:false,depthWrite:false,
    uniforms:{photo:{value:target.texture},pixel:{value:new T.Vector2()}},
    vertexShader:`
      varying vec2 st;
      void main() {
        st=uv;
        gl_Position=vec4(position.xy,1.,1.);
      }`,
    fragmentShader:`
      varying vec2 st;
      uniform sampler2D photo;
      uniform vec2 pixel;
      void main(){
        vec3 c=texture2D(photo,st).rgb*2.;
        for(int i=0;i<12;i++){
          float a=float(i)*2.4;
          vec2 tap=vec2(cos(a),sin(a))*sqrt(float(i)+.5);
          c+=texture2D(photo,st+tap*pixel).rgb;
        }
        float light=1.-.46*dot(st-.5,st-.5);
        gl_FragColor=vec4(c/14.*light,0.);
      }`
  }))
  mesh.frustumCulled=false
  mesh.renderOrder=-1
  return mesh
}

function light(scene,color,strength,x,y,z) {
  const sun=new T.DirectionalLight(color,strength)
  sun.position.set(x,y,z)
  scene.add(sun)
  return sun
}

export class Portrait {
  constructor(people,picture) {
    this.people=people
    this.picture=picture
    const scene=this.scene=new T.Scene()
    picture.follow(scene)
    this.camera=new T.PerspectiveCamera(32,1,.04,30)
    this.photo=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,samples:4})
    this.backdrop=backdrop(this.photo)
    this.fill=new T.HemisphereLight(0xfff8fe,0xffdac5,1.56)
    scene.add(this.backdrop,this.fill)
    this.key=light(scene,0xffefd6,2.23,-3,4,4)
    this.rim=light(scene,0xffdfa7,2,2,2,-3)
    this.cast=new CastView(scene,people.cast.models)
    const floor=new T.PlaneGeometry(1.1,.62)
    const shade=new T.MeshBasicMaterial({map:softDot(),transparent:true,color:0x443447,opacity:.44,depthWrite:false})
    this.shadows=[-1,1].map(()=>{
      const shadow=new T.Mesh(floor,shade)
      shadow.rotation.x=-Math.PI/2
      scene.add(shadow)
      return shadow
    })
  }
  prepare(renderer,world,social,sky,w,h) {
    const rect=social.panel.getBoundingClientRect()
    const side=rect.left>w*.3
    this.width=side?rect.left:w
    this.height=side?h:rect.top
    this.camera.setViewOffset(w,h,(w-this.width)/2,(h-this.height)/2,w,h)
    this.photo.setSize(Math.round(w*.52),Math.round(h*.52))
    const {x,y,z}=social.person
    // Freeze only the distant scenery. The closer actors and their expressions
    // use their own clock, without having to move the parked car or the crowd.
    const lens=new T.PerspectiveCamera(37,w/h,1.94,1600)
    lens.setViewOffset(w,h,0,(h-this.height)*.45,w,h)
    const a=-2.42
    lens.position.set(x+Math.sin(a)*2.25,y+1.55,z-Math.cos(a)*2.25)
    lens.lookAt(x,y+1.38,z)
    this.people.update(social.game,social.person)
    renderer.setRenderTarget(this.photo)
    renderer.render(world,lens)
    renderer.setRenderTarget(null)
    const blur=clamp(Math.min(w,h)/416,1.3,2.6)
    this.backdrop.material.uniforms.pixel.value.set(blur/w,blur/h)
    // The camera opens up after dark, so the lights here come down by as much.
    const dim=.95/sky.exposure
    this.fill.intensity=(1.59-sky.night*.62)*dim
    this.key.intensity=(2.6-sky.night*1.1)*dim
    this.key.color.set(sky.dusk>.5?0xffce9b:0xffeed9)
    this.rim.color.set(sky.night>.4?0x79d7ff:0xffe5b4)
    this.rim.intensity=(2.3+sky.dusk)*dim
    this.chat=social.chat
    this.w=w
    this.h=h
  }
  render(renderer,world,social,sky,w,h) {
    if (this.chat!==social.chat || this.w!==w || this.h!==h) this.prepare(renderer,world,social,sky,w,h)
    const {time:t,elapsed=0,action}=social
    const dance=action==='dance'?smooth(0,.62,elapsed)*(1-smooth(4.13,4.8,elapsed)):0
    const pair=action==='kiss'?smooth(0,.68,elapsed)*(1-smooth(2.4,3.1,elapsed)):0
    const turn=action==='kiss'?smooth(.16,.88,elapsed)*(1-smooth(2.19,2.98,elapsed)):0
    const lean=action==='kiss'?smooth(.72,1.36,elapsed)*(1-smooth(1.83,2.46,elapsed)):0
    const speaking=smooth(0,.12,t-social.spoken)*smooth(0,.32,social.speakUntil-t)*(1-pair)
    const mouth=speaking*(.49+.32*Math.sin(19*t)+.18*Math.sin(33*t))
    const wave=smooth(0,.31,t)*(1-smooth(1.13,1.57,t))*(1-pair)*(1-dance)
    const phase=elapsed*Math.PI*2
    const pose={
      dance,lean,scale:1,y:0,
      x:.456*pair-.217*lean+dance*(.571-.065*Math.cos(phase)),
      z:-.017*lean,
      a:Math.PI+.5*Math.PI*turn+.37*dance,
      phase,style:social.person.style,wave,gesture:speaking*(1-wave)*(1-dance),
      face:{speak:mouth,tilt:.032*Math.sin(t*2.4)*(1-lean)+.296*lean,nod:.034*speaking*Math.cos(t*6.4)+.47*lean,blink:smooth(.4,.88,lean)}
    }
    this.cast.begin()
    this.people.draw(pose,t,0,this.cast)
    if (pair+dance>0) {
      this.people.draw({
        ...pose,style:PLAYER,wave:0,gesture:0,phase:phase+.46,
        a:Math.PI*(.5+.5*dance)-.37*dance,
        x:-pose.x-(1-pair-dance)*2.4,z:-pose.z,
        face:{...pose.face,speak:0}
      },t,0,this.cast)
    }
    this.cast.end()
    for (let i=0;i<2;i++) {
      const shadow=this.shadows[i]
      shadow.visible=dance>.84
      shadow.position.set((i===0?-1:1)*pose.x,-.012,0)
    }
    const aspect=this.width/this.height
    const normal=Math.max(.974,.73/aspect)
    const kiss=mix(Math.max(1,1.37/aspect),Math.max(.69,.85/aspect),lean)
    const span=mix(mix(normal,kiss,pair),Math.max(2.17,2.51/aspect),dance)
    const aim=mix(mix(1.37,1.42+.066*lean,pair),.968,dance)
    const cam=this.camera, distance=2.35
    cam.fov=2*Math.atan(span*h/this.height/distance*.5)*180/Math.PI
    cam.position.set(.085*Math.sin(t*.57),aim+.163,distance)
    cam.lookAt(0,aim,0)
    cam.updateProjectionMatrix()
    this.picture.draw(this.scene,cam,{world:false,time:t})
  }
}
